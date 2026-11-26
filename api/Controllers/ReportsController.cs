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

    public ReportsController(ApplicationDbContext context, UserManager<ApplicationUser> userManager, ModerationService moderation)
    {
        _context = context;
        _userManager = userManager;
        _moderation = moderation;
    }

    [HttpPost]
    [EnableRateLimiting("write")]
    public async Task<IActionResult> Create(CreateReportDto dto)
    {
        var userId = _userManager.GetUserId(User)!;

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

        // Várias pessoas diferentes denunciaram? Oculta preventivamente até um admin revisar.
        var distinctReporters = await _context.Reports
            .Where(r => r.TargetType == dto.TargetType && r.TargetId == dto.TargetId && r.Status == "open")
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
}
