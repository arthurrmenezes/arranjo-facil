using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

/// <summary>Moderação: ocultar conteúdo, fila de denúncias e histórico.</summary>
public partial class AdminController
{
    // ───────────────────────── Ocultar / reexibir ─────────────────────────

    [HttpPost("musics/{id:guid}/hide")]
    public async Task<IActionResult> HideMusic(Guid id, [FromBody] HideContentDto dto)
    {
        var m = await _context.Musics.FindAsync(id);
        if (m == null) return NotFound();
        m.IsHidden = dto.Hidden;
        m.HiddenReason = dto.Hidden ? dto.Reason?.Trim() : null;
        _moderation.Log(User, dto.Hidden ? "hide" : "unhide", "music", id.ToString(), m.Title, dto.Reason);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("playlists/{id:guid}/hide")]
    public async Task<IActionResult> HidePlaylist(Guid id, [FromBody] HideContentDto dto)
    {
        var p = await _context.Playlists.FindAsync(id);
        if (p == null) return NotFound();
        p.IsHidden = dto.Hidden;
        p.HiddenReason = dto.Hidden ? dto.Reason?.Trim() : null;
        _moderation.Log(User, dto.Hidden ? "hide" : "unhide", "playlist", id.ToString(), p.Title, dto.Reason);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    // ───────────────────────── Denúncias ─────────────────────────

    [HttpGet("reports")]
    public async Task<ActionResult<PagedResult<AdminReportDto>>> GetReports(
        [FromQuery] string? status = "open",
        [FromQuery] string? targetType = null,
        [FromQuery] int page = 1,
        [FromQuery] int limit = 20)
    {
        (page, limit) = Normalize(page, limit);
        var query = _context.Reports.AsQueryable();
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(r => r.Status == status);
        if (!string.IsNullOrWhiteSpace(targetType)) query = query.Where(r => r.TargetType == targetType);

        var total = await query.CountAsync();
        var reports = await query.OrderByDescending(r => r.CreatedAt)
            .Skip((page - 1) * limit).Take(limit)
            .Select(r => new AdminReportDto
            {
                Id = r.Id,
                TargetType = r.TargetType,
                TargetId = r.TargetId,
                Reason = r.Reason,
                Details = r.Details,
                Status = r.Status,
                ResolutionNote = r.ResolutionNote,
                CreatedAt = r.CreatedAt,
                ResolvedAt = r.ResolvedAt,
                ReporterId = r.ReporterId,
                ReporterName = r.Reporter != null ? r.Reporter.Name : "(conta apagada)",
            })
            .ToListAsync();

        await FillTargets(reports);
        return new PagedResult<AdminReportDto> { Items = reports, Total = total, Page = page, Limit = limit };
    }

    /// <summary>Preenche título, dono e estado do alvo de cada denúncia + quantas denúncias abertas ele tem.</summary>
    private async Task FillTargets(List<AdminReportDto> reports)
    {
        var nowUtc = DateTimeOffset.UtcNow;
        var musicIds = reports.Where(r => r.TargetType == ReportTargets.Music).Select(r => Guid.TryParse(r.TargetId, out var g) ? g : Guid.Empty).ToList();
        var playlistIds = reports.Where(r => r.TargetType == ReportTargets.Playlist).Select(r => Guid.TryParse(r.TargetId, out var g) ? g : Guid.Empty).ToList();
        var userIds = reports.Where(r => r.TargetType == ReportTargets.User).Select(r => r.TargetId).ToList();

        var musics = await _context.Musics.Where(m => musicIds.Contains(m.Id))
            .Select(m => new { Id = m.Id.ToString(), m.Title, m.AuthorId, Owner = m.Author!.Name, m.IsHidden }).ToListAsync();
        var playlists = await _context.Playlists.Where(p => playlistIds.Contains(p.Id))
            .Select(p => new { Id = p.Id.ToString(), p.Title, p.AuthorId, Owner = p.Author!.Name, p.IsHidden }).ToListAsync();
        var users = await _context.Users.Where(u => userIds.Contains(u.Id))
            .Select(u => new { u.Id, u.Name, Banned = u.BannedAt != null && u.LockoutEnd > nowUtc }).ToListAsync();

        var keys = reports.Select(r => r.TargetType + ":" + r.TargetId).Distinct().ToList();
        var openCounts = await _context.Reports.Where(r => r.Status == "open" && keys.Contains(r.TargetType + ":" + r.TargetId))
            .GroupBy(r => r.TargetType + ":" + r.TargetId).Select(g => new { g.Key, Count = g.Count() }).ToListAsync();

        foreach (var r in reports)
        {
            r.OpenReportsOnTarget = openCounts.FirstOrDefault(c => c.Key == r.TargetType + ":" + r.TargetId)?.Count ?? 0;
            switch (r.TargetType)
            {
                case ReportTargets.Music:
                    var m = musics.FirstOrDefault(x => x.Id == r.TargetId);
                    if (m != null) { r.TargetLabel = m.Title; r.OwnerId = m.AuthorId; r.OwnerName = m.Owner; r.TargetHidden = m.IsHidden; r.TargetExists = true; }
                    break;
                case ReportTargets.Playlist:
                    var p = playlists.FirstOrDefault(x => x.Id == r.TargetId);
                    if (p != null) { r.TargetLabel = p.Title; r.OwnerId = p.AuthorId; r.OwnerName = p.Owner; r.TargetHidden = p.IsHidden; r.TargetExists = true; }
                    break;
                case ReportTargets.User:
                    var u = users.FirstOrDefault(x => x.Id == r.TargetId);
                    if (u != null) { r.TargetLabel = u.Name; r.OwnerId = u.Id; r.OwnerName = u.Name; r.TargetHidden = u.Banned; r.TargetExists = true; }
                    break;
            }
        }
    }

    /// <summary>
    /// Resolve uma denúncia (e todas as outras abertas sobre o mesmo alvo) aplicando uma ação:
    /// dismiss (improcedente), hide (oculta conteúdo), delete (apaga conteúdo),
    /// warn (advertência ao autor), ban (bane o autor).
    /// </summary>
    [HttpPost("reports/{id:guid}/resolve")]
    public async Task<IActionResult> ResolveReport(Guid id, [FromBody] ResolveReportDto dto)
    {
        var report = await _context.Reports.FindAsync(id);
        if (report == null) return NotFound();

        string? ownerId = null;
        string? label = null;
        Music? music = null;
        Playlist? playlist = null;
        if (report.TargetType == ReportTargets.Music && Guid.TryParse(report.TargetId, out var mid))
        {
            music = await _context.Musics.FindAsync(mid);
            ownerId = music?.AuthorId; label = music?.Title;
        }
        else if (report.TargetType == ReportTargets.Playlist && Guid.TryParse(report.TargetId, out var pid))
        {
            playlist = await _context.Playlists.FindAsync(pid);
            ownerId = playlist?.AuthorId; label = playlist?.Title;
        }
        else if (report.TargetType == ReportTargets.User)
        {
            ownerId = report.TargetId;
        }

        var note = dto.Note?.Trim();
        switch (dto.Action)
        {
            case "dismiss":
                // Improcedente: se foi ocultado automaticamente, volta a aparecer
                if (music is { IsHidden: true } && music.HiddenReason?.StartsWith("Ocultada automaticamente") == true) { music.IsHidden = false; music.HiddenReason = null; }
                if (playlist is { IsHidden: true } && playlist.HiddenReason?.StartsWith("Ocultada automaticamente") == true) { playlist.IsHidden = false; playlist.HiddenReason = null; }
                break;
            case "hide":
                if (music != null) { music.IsHidden = true; music.HiddenReason = note ?? "Violação das diretrizes"; }
                else if (playlist != null) { playlist.IsHidden = true; playlist.HiddenReason = note ?? "Violação das diretrizes"; }
                else return BadRequest("Este alvo não pode ser ocultado.");
                break;
            case "delete":
                if (music != null) _context.Musics.Remove(music);
                else if (playlist != null) _context.Playlists.Remove(playlist);
                else return BadRequest("Use 'ban' para perfis.");
                break;
            case "warn":
            case "ban":
                if (ownerId == null) return BadRequest("Autor não encontrado.");
                // Oculta o conteúdo denunciado também
                if (music != null) { music.IsHidden = true; music.HiddenReason = note ?? "Violação das diretrizes"; }
                if (playlist != null) { playlist.IsHidden = true; playlist.HiddenReason = note ?? "Violação das diretrizes"; }
                await _context.SaveChangesAsync();
                var reason = note ?? $"Denúncia: {report.Reason}";
                if (dto.Action == "warn")
                    await WarnUser(ownerId, new WarnUserDto { Reason = reason, NotifyByEmail = dto.NotifyByEmail });
                else
                {
                    var res = await BlockUser(ownerId, new BlockUserDto { Blocked = true, Days = dto.BanDays, Reason = reason, NotifyByEmail = dto.NotifyByEmail, HideContent = dto.HideAllContent });
                    if (res is BadRequestObjectResult) return res;
                }
                break;
            default:
                return BadRequest("Ação inválida.");
        }

        // Fecha todas as denúncias abertas sobre o mesmo alvo
        var siblings = await _context.Reports
            .Where(r => r.Status == "open" && r.TargetType == report.TargetType && r.TargetId == report.TargetId)
            .ToListAsync();
        if (!siblings.Contains(report)) siblings.Add(report);
        foreach (var r in siblings)
        {
            r.Status = dto.Action == "dismiss" ? "dismissed" : "resolved";
            r.ResolutionNote = $"{dto.Action}{(string.IsNullOrEmpty(note) ? "" : ": " + note)}";
            r.ResolvedAt = DateTime.UtcNow;
            r.ResolvedById = CurrentUserId;
        }

        if (dto.Action is "dismiss" or "hide" or "delete")
            _moderation.Log(User, "report_" + dto.Action, report.TargetType, report.TargetId, label, note);

        await _context.SaveChangesAsync();
        return NoContent();
    }

    // ───────────────────────── Histórico ─────────────────────────

    [HttpGet("logs")]
    public async Task<ActionResult<PagedResult<ModerationLog>>> GetLogs([FromQuery] string? targetId, [FromQuery] int page = 1, [FromQuery] int limit = 30)
    {
        (page, limit) = Normalize(page, limit);
        var query = _context.ModerationLogs.AsQueryable();
        if (!string.IsNullOrWhiteSpace(targetId)) query = query.Where(l => l.TargetId == targetId);
        var total = await query.CountAsync();
        var items = await query.OrderByDescending(l => l.CreatedAt).Skip((page - 1) * limit).Take(limit).ToListAsync();
        return new PagedResult<ModerationLog> { Items = items, Total = total, Page = page, Limit = limit };
    }
}
