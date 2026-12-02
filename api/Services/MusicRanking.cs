using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Services;

/// <summary>
/// Rankings de cifras usados na home e no Top 100.
/// - trending ("Em alta"): visualizações dos últimos 7 dias; o que faltar é completado com os
///   últimos 30 dias e, por fim, com o total de todos os tempos. Cada cifra aparece uma única vez,
///   na melhor posição que conquistou.
/// - all ("Todos os tempos"): total acumulado de visualizações.
/// </summary>
public static class MusicRanking
{
    /// <summary>Categorias oficiais (mesma lista do site).</summary>
    public static readonly HashSet<string> Categories = new() { "Sertanejo", "Gospel", "MPB", "Rock", "Pop", "Pagode", "Samba", "Forró", "Outros" };

    public static IQueryable<MusicDto> Project(IQueryable<Music> q) => q.Select(m => new MusicDto
    {
        Id = m.Id, Title = m.Title, Artist = m.Artist, OriginalKey = m.OriginalKey, Tuning = m.Tuning,
        Category = m.Category, Visibility = m.Visibility, Tags = m.Tags, Capo = m.Capo, Bpm = m.Bpm, Likes = m.Likes, Favorites = m.Favorites,
        Views = m.Views, CreatedAt = m.CreatedAt, UpdatedAt = m.UpdatedAt, AuthorId = m.AuthorId,
        Author = m.Author == null ? null : new PublicUserDto { Id = m.Author.Id, Name = m.Author.Name, Username = m.Author.UserName ?? "", Avatar = m.Author.Avatar },
    });

    private static IQueryable<Music> Public(ApplicationDbContext db, string? category)
    {
        var q = db.Musics.AsNoTracking().Where(m => m.Visibility == "public" && !m.IsHidden);
        if (!string.IsNullOrWhiteSpace(category) && category != "Todas") q = q.Where(m => m.Category == category);
        return q;
    }

    /// <summary>Ids ordenados por visualizações registradas desde a data.</summary>
    private static Task<List<Guid>> RankSince(ApplicationDbContext db, IQueryable<Music> pool, DateTime since, int limit) =>
        db.MusicViews.AsNoTracking()
            .Where(v => v.ViewedAt >= since)
            .GroupBy(v => v.MusicId)
            .Select(g => new { MusicId = g.Key, Count = g.Count() })
            .Join(pool, r => r.MusicId, m => m.Id, (r, m) => r)
            .OrderByDescending(r => r.Count).ThenBy(r => r.MusicId)
            .Take(limit)
            .Select(r => r.MusicId)
            .ToListAsync();

    public static async Task<List<MusicDto>> TrendingAsync(ApplicationDbContext db, int limit, string? category = null)
    {
        var pool = Public(db, category);
        var now = DateTime.UtcNow;

        // Ordem final sem repetição: 7 dias → 30 dias → todos os tempos
        var ordered = new List<Guid>();
        var seen = new HashSet<Guid>();
        void Append(IEnumerable<Guid> ids)
        {
            foreach (var id in ids)
                if (ordered.Count < limit && seen.Add(id)) ordered.Add(id);
        }

        Append(await RankSince(db, pool, now.AddDays(-7), limit));
        if (ordered.Count < limit) Append(await RankSince(db, pool, now.AddDays(-30), limit));
        if (ordered.Count < limit)
            Append(await pool.OrderByDescending(m => m.Views).ThenByDescending(m => m.CreatedAt).Take(limit + ordered.Count).Select(m => m.Id).ToListAsync());

        var items = await Project(pool.Where(m => ordered.Contains(m.Id))).ToListAsync();
        var byId = items.ToDictionary(i => i.Id);
        return ordered.Where(byId.ContainsKey).Select(id => byId[id]).ToList();
    }

    public static Task<List<MusicDto>> AllTimeAsync(ApplicationDbContext db, int limit, string? category = null) =>
        Project(Public(db, category).Where(m => m.Views > 0).OrderByDescending(m => m.Views).ThenByDescending(m => m.CreatedAt).Take(limit))
            .ToListAsync();
}
