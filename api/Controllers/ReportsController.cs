using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

/// <summary>Denúncias feitas pelos usuários. A revisão é feita no painel admin.</summary>
[ApiController]
[Route("api/reports")]
[Authorize]
public class ReportsController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ModerationService _moderation;
    private readonly IEmailService _email;
    private readonly IConfiguration _config;
    private readonly ILogger<ReportsController> _logger;
    private readonly KeyedLocks _locks;

    public ReportsController(ApplicationDbContext context, UserManager<ApplicationUser> userManager, ModerationService moderation,
        IEmailService email, IConfiguration config, ILogger<ReportsController> logger, KeyedLocks locks)
    {
        _locks = locks;
        _email = email;
        _config = config;
        _logger = logger;
        _context = context;
        _userManager = userManager;
        _moderation = moderation;
    }

    [HttpPost]
    [EnableRateLimiting("write")]
    public async Task<IActionResult> Create(CreateReportDto dto)
    {
        var userId = _userManager.GetUserId(User)!;

        // Uma denúncia por vez por pessoa: sem isso, várias iguais ao mesmo tempo passam todas pela conferência de duplicadas
        using var reportLock = await _locks.AcquireAsync("report:" + userId);

        if (!ReportTargets.All.Contains(dto.TargetType)) return BadRequest("Tipo inválido.");
        if (!ReportReasons.All.Contains(dto.Reason)) return BadRequest("Motivo inválido.");

        // O alvo precisa existir e não pode ser você mesmo / seu conteúdo
        string? ownerId = dto.TargetType switch
        {
            ReportTargets.Music when Guid.TryParse(dto.TargetId, out var mid) =>
                await _context.Musics.Where(m => m.Id == mid).Select(m => m.AuthorId).FirstOrDefaultAsync(),
            ReportTargets.Playlist when Guid.TryParse(dto.TargetId, out var pid) =>
                await _context.Playlists.Where(p => p.Id == pid).Select(p => p.AuthorId).FirstOrDefaultAsync(),
            ReportTargets.User =>
                await _context.Users.Where(u => u.Id == dto.TargetId).Select(u => u.Id).FirstOrDefaultAsync(),
            _ => null,
        };
        if (ownerId == null) return NotFound();
        if (ownerId == userId) return BadRequest("Você não pode denunciar seu próprio conteúdo.");

        var since = DateTime.UtcNow.AddDays(-1);
        if (await _context.Reports.CountAsync(r => r.ReporterId == userId && r.CreatedAt >= since) >= _moderation.MaxReportsPerDay)
            return StatusCode(429, "Você atingiu o limite de denúncias por hoje.");

        // Uma denúncia aberta por pessoa por alvo
        var duplicate = await _context.Reports.AnyAsync(r => r.ReporterId == userId && r.TargetType == dto.TargetType
                                                          && r.TargetId == dto.TargetId && r.Status == "open");
        if (duplicate) return Ok(new { message = "Você já denunciou este conteúdo. Ele está em análise." });

        _context.Reports.Add(new Report
        {
            TargetType = dto.TargetType,
            TargetId = dto.TargetId,
            Reason = dto.Reason,
            Details = dto.Details?.Trim(),
            ReporterId = userId,
            CreatedAt = DateTime.UtcNow,
        });
        await _context.SaveChangesAsync();

        // Avisa os admins só na primeira denúncia do item na última hora (evita encher a caixa de e-mail)
        var recentOnTarget = await _context.Reports.CountAsync(r => r.TargetType == dto.TargetType && r.TargetId == dto.TargetId && r.CreatedAt >= DateTime.UtcNow.AddHours(-1));
        if (recentOnTarget <= 1) await NotifyAdminsAsync(dto, userId);

        // Várias pessoas diferentes denunciaram? Oculta preventivamente até um admin revisar.
        // Só contam contas "de verdade": e-mail confirmado e mais de 7 dias de cadastro.
        // Assim, 3 contas recém-criadas não conseguem tirar do ar o conteúdo de outra pessoa.
        var trustedSince = DateTime.UtcNow.AddDays(-7);
        var distinctReporters = await _context.Reports
            .Where(r => r.TargetType == dto.TargetType && r.TargetId == dto.TargetId && r.Status == "open")
            .Where(r => r.Reporter != null && r.Reporter.EmailConfirmed && r.Reporter.CreatedAt <= trustedSince)
            .Select(r => r.ReporterId).Distinct().CountAsync();

        if (distinctReporters >= _moderation.AutoHideReportThreshold)
        {
            if (dto.TargetType == ReportTargets.Music && Guid.TryParse(dto.TargetId, out var mid))
            {
                var m = await _context.Musics.FindAsync(mid);
                if (m != null && !m.IsHidden) { m.IsHidden = true; m.HiddenReason = "Ocultada automaticamente por denúncias (em análise)"; }
            }
            else if (dto.TargetType == ReportTargets.Playlist && Guid.TryParse(dto.TargetId, out var pid))
            {
                var p = await _context.Playlists.FindAsync(pid);
                if (p != null && !p.IsHidden) { p.IsHidden = true; p.HiddenReason = "Ocultada automaticamente por denúncias (em análise)"; }
            }
            await _context.SaveChangesAsync();
        }

        return Ok(new { message = "Denúncia enviada. Obrigado por ajudar a manter a comunidade saudável!" });
    }

    private static readonly Dictionary<string, string> ReasonLabels = new()
    {
        ["spam"] = "Spam ou propaganda",
        ["ofensivo"] = "Conteúdo ofensivo",
        ["assedio"] = "Assédio ou ataque pessoal",
        ["conteudo_falso"] = "Não é uma cifra / conteúdo falso",
        ["direitos_autorais"] = "Direitos autorais",
        ["outro"] = "Outro",
    };

    /// <summary>Avisa todos os admins por email. Falha no envio não impede a denúncia.</summary>
    private async Task NotifyAdminsAsync(CreateReportDto dto, string reporterId)
    {
        try
        {
            var admins = await _userManager.GetUsersInRoleAsync(Roles.Admin);
            if (admins.Count == 0) return;

            var reporter = await _context.Users.Where(u => u.Id == reporterId).Select(u => u.Name).FirstOrDefaultAsync() ?? "Alguém";
            string? label = dto.TargetType switch
            {
                ReportTargets.Music when Guid.TryParse(dto.TargetId, out var m) =>
                    await _context.Musics.Where(x => x.Id == m).Select(x => x.Title + " — " + x.Artist).FirstOrDefaultAsync(),
                ReportTargets.Playlist when Guid.TryParse(dto.TargetId, out var p) =>
                    await _context.Playlists.Where(x => x.Id == p).Select(x => x.Title).FirstOrDefaultAsync(),
                ReportTargets.User =>
                    await _context.Users.Where(x => x.Id == dto.TargetId).Select(x => x.Name + " (@" + x.UserName + ")").FirstOrDefaultAsync(),
                _ => null,
            };
            var tipo = dto.TargetType switch { ReportTargets.Music => "cifra", ReportTargets.Playlist => "playlist", _ => "perfil" };
            var open = await _context.Reports.CountAsync(r => r.Status == "open");
            var link = (_config["App:FrontendUrl"] ?? "http://localhost:5173").TrimEnd('/') + "/admin/reports";
            Func<string?, string> enc = s => System.Net.WebUtility.HtmlEncode(s ?? string.Empty);
            var motivo = ReasonLabels.GetValueOrDefault(dto.Reason, dto.Reason);

            var html =
                "<div style='font-family:Arial,sans-serif;max-width:560px'>" +
                "<h2 style='margin:0 0 12px'>🚩 Nova denúncia</h2>" +
                $"<p><b>{enc(reporter)}</b> denunciou a {tipo} <b>{enc(label ?? dto.TargetId)}</b>.</p>" +
                $"<p><b>Motivo:</b> {enc(motivo)}</p>" +
                (string.IsNullOrWhiteSpace(dto.Details) ? "" : $"<p><b>Detalhes:</b> “{enc(dto.Details)}”</p>") +
                $"<p>Denúncias abertas no momento: <b>{open}</b></p>" +
                $"<p><a href='{link}' style='display:inline-block;background:#0d9488;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none'>Revisar no painel</a></p>" +
                "</div>";

            foreach (var admin in admins.Where(a => !string.IsNullOrEmpty(a.Email)))
                await _email.SendEmailAsync(admin.Name, admin.Email!, $"[Denúncia] {tipo}: {label ?? dto.TargetId}", html);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Falha ao notificar admins sobre denúncia");
        }
    }
}
