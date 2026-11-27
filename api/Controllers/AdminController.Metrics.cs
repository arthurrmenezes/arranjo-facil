using ArranjoFacil.API.DTOs;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

/// <summary>Métricas de produto para o dashboard (crescimento, engajamento, conteúdo).</summary>
public partial class AdminController
{
    [HttpGet("metrics")]
    public async Task<ActionResult<AdminMetricsDto>> GetMetrics([FromQuery] int days = 30)
    {
        var nowUtc = DateTimeOffset.UtcNow;
        days = Math.Clamp(days, 7, 365);
        var now = DateTime.UtcNow;
        var start = now.Date.AddDays(-(days - 1));
        var prevStart = start.AddDays(-days);

        // ── Séries diárias ──
        var usersByDay = await _context.Users.Where(u => u.CreatedAt >= start)
            .GroupBy(u => u.CreatedAt.Date).Select(g => new { Day = g.Key, Count = g.Count() }).ToListAsync();
        var musicsByDay = await _context.Musics.Where(m => m.CreatedAt >= start)
            .GroupBy(m => m.CreatedAt.Date).Select(g => new { Day = g.Key, Count = g.Count() }).ToListAsync();
        var playlistsByDay = await _context.Playlists.Where(p => p.CreatedAt >= start)
            .GroupBy(p => p.CreatedAt.Date).Select(g => new { Day = g.Key, Count = g.Count() }).ToListAsync();
        var viewsByDay = await _context.MusicViews.Where(v => v.ViewedAt >= start)
            .GroupBy(v => v.ViewedAt.Date).Select(g => new { Day = g.Key, Count = g.Count() }).ToListAsync();
        var reportsByDay = await _context.Reports.Where(r => r.CreatedAt >= start)
            .GroupBy(r => r.CreatedAt.Date).Select(g => new { Day = g.Key, Count = g.Count() }).ToListAsync();

        var series = Enumerable.Range(0, days).Select(i =>
        {
            var d = start.AddDays(i);
            return new DailyPointDto
            {
                Date = d.ToString("yyyy-MM-dd"),
                Users = usersByDay.FirstOrDefault(x => x.Day == d)?.Count ?? 0,
                Musics = musicsByDay.FirstOrDefault(x => x.Day == d)?.Count ?? 0,
                Playlists = playlistsByDay.FirstOrDefault(x => x.Day == d)?.Count ?? 0,
                Views = viewsByDay.FirstOrDefault(x => x.Day == d)?.Count ?? 0,
                Reports = reportsByDay.FirstOrDefault(x => x.Day == d)?.Count ?? 0,
            };
        }).ToList();

        // ── Período atual x anterior ──
        async Task<PeriodCompareDto> Compare(IQueryable<DateTime> dates) => new()
        {
            Current = await dates.CountAsync(d => d >= start),
            Previous = await dates.CountAsync(d => d >= prevStart && d < start),
        };

        // ── Usuários ativos (último acesso) ──
        var dau = await _context.Users.CountAsync(u => u.LastSeenAt >= now.AddDays(-1));
        var wau = await _context.Users.CountAsync(u => u.LastSeenAt >= now.AddDays(-7));
        var mau = await _context.Users.CountAsync(u => u.LastSeenAt >= now.AddDays(-30));

        // ── Funil dos cadastrados no período ──
        var cohort = _context.Users.Where(u => u.CreatedAt >= start);
        var funnel = new FunnelDto
        {
            SignedUp = await cohort.CountAsync(),
            ConfirmedEmail = await cohort.CountAsync(u => u.EmailConfirmed),
            CreatedMusic = await cohort.CountAsync(u => u.Musics.Any()),
            CreatedPlaylist = await cohort.CountAsync(u => u.Playlists.Any()),
            ReturnedAfterFirstDay = await cohort.CountAsync(u => u.LastSeenAt != null && u.LastSeenAt > u.CreatedAt.AddDays(1)),
        };

        // ── Retenção: dos que se cadastraram há mais de 7 dias, quantos voltaram na última semana ──
        var olderThan7 = _context.Users.Where(u => u.CreatedAt < now.AddDays(-7));
        var olderCount = await olderThan7.CountAsync();
        var returned = await olderThan7.CountAsync(u => u.LastSeenAt >= now.AddDays(-7));

        // ── Conteúdo ──
        var topViewed = await _context.MusicViews.Where(v => v.ViewedAt >= start)
            .GroupBy(v => v.MusicId).Select(g => new { MusicId = g.Key, Count = g.Count() })
            .OrderByDescending(x => x.Count).Take(10)
            .Join(_context.Musics, x => x.MusicId, m => m.Id, (x, m) => new RankItemDto { Id = m.Id.ToString(), Label = m.Title, Sub = m.Artist, Value = x.Count })
            .ToListAsync();

        var topArtists = await _context.Musics.Where(m => !m.IsHidden)
            .GroupBy(m => m.Artist).Select(g => new RankItemDto { Id = g.Key, Label = g.Key, Value = g.Count(), Sub = g.Sum(m => m.Views) + " views" })
            .OrderByDescending(x => x.Value).Take(10).ToListAsync();

        var topContributors = await _context.Musics.Where(m => m.CreatedAt >= start)
            .GroupBy(m => new { m.AuthorId, m.Author!.Name }).Select(g => new RankItemDto { Id = g.Key.AuthorId, Label = g.Key.Name, Value = g.Count() })
            .OrderByDescending(x => x.Value).Take(10).ToListAsync();

        var categoryViews = await _context.MusicViews.Where(v => v.ViewedAt >= start)
            .Join(_context.Musics, v => v.MusicId, m => m.Id, (v, m) => m.Category)
            .GroupBy(c => c).Select(g => new RankItemDto { Id = g.Key, Label = g.Key, Value = g.Count() })
            .OrderByDescending(x => x.Value).ToListAsync();

        var totalMusics = await _context.Musics.CountAsync();
        var authors = await _context.Musics.Select(m => m.AuthorId).Distinct().CountAsync();

        return new AdminMetricsDto
        {
            Days = days,
            Series = series,
            NewUsers = await Compare(_context.Users.Select(u => u.CreatedAt)),
            NewMusics = await Compare(_context.Musics.Select(m => m.CreatedAt)),
            NewPlaylists = await Compare(_context.Playlists.Select(p => p.CreatedAt)),
            Views = await Compare(_context.MusicViews.Select(v => v.ViewedAt)),
            Reports = await Compare(_context.Reports.Select(r => r.CreatedAt)),
            Dau = dau,
            Wau = wau,
            Mau = mau,
            TotalUsers = await _context.Users.CountAsync(),
            Funnel = funnel,
            RetentionBase = olderCount,
            RetentionReturned = returned,
            TopViewed = topViewed,
            TopArtists = topArtists,
            TopContributors = topContributors,
            CategoryViews = categoryViews,
            MusicsWithoutViews = await _context.Musics.CountAsync(m => m.Views == 0),
            MusicsInOutros = await _context.Musics.CountAsync(m => m.Category == "Outros"),
            AvgMusicsPerAuthor = authors == 0 ? 0 : Math.Round((double)totalMusics / authors, 1),
            OpenReports = await _context.Reports.CountAsync(r => r.Status == "open"),
            HiddenContent = await _context.Musics.CountAsync(m => m.IsHidden) + await _context.Playlists.CountAsync(p => p.IsHidden),
            BannedUsers = await _context.Users.CountAsync(u => u.BannedAt != null && u.LockoutEnd > nowUtc),
        };
    }
}
