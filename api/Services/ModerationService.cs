using System.Globalization;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using ArranjoFacil.API.Data;
using ArranjoFacil.API.Models;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Services;

/// <summary>
/// Regras anti-abuso: palavras bloqueadas, emails descartáveis, limites por conta nova,
/// contagem de visualizações sem repetição e histórico de moderação.
/// Tudo configurável na seção "Moderation" do appsettings.
/// </summary>
public class ModerationService
{
    private readonly ApplicationDbContext _context;
    private readonly IConfiguration _config;

    private static readonly string[] DefaultDisposableDomains =
    {
        "mailinator.com", "10minutemail.com", "guerrillamail.com", "tempmail.com", "temp-mail.org",
        "yopmail.com", "trashmail.com", "sharklasers.com", "getnada.com", "dispostable.com",
        "maildrop.cc", "fakeinbox.com", "throwawaymail.com", "mohmal.com", "emailondeck.com",
    };

    public ModerationService(ApplicationDbContext context, IConfiguration config)
    {
        _context = context;
        _config = config;
    }

    private IConfigurationSection Section => _config.GetSection("Moderation");

    public int MaxMusicsPerDay => Section.GetValue("MaxMusicsPerDay", 30);
    public int MaxMusicsPerDayNewAccount => Section.GetValue("MaxMusicsPerDayNewAccount", 5);
    public int MaxPlaylistsPerDay => Section.GetValue("MaxPlaylistsPerDay", 20);
    public int MaxReportsPerDay => Section.GetValue("MaxReportsPerDay", 20);
    /// <summary>Denúncias distintas que ocultam o conteúdo automaticamente até um admin revisar.</summary>
    public int AutoHideReportThreshold => Section.GetValue("AutoHideReportThreshold", 3);

    public bool IsDisposableEmail(string email)
    {
        var domain = email.Split('@').LastOrDefault()?.Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(domain)) return true;
        var extra = Section.GetSection("DisposableEmailDomains").Get<string[]>() ?? Array.Empty<string>();
        return DefaultDisposableDomains.Concat(extra).Any(d => domain == d || domain.EndsWith("." + d));
    }

    /// <summary>Retorna a primeira palavra bloqueada encontrada nos textos, ou null.</summary>
    public string? FindBlockedWord(params string?[] texts)
    {
        var words = Section.GetSection("BlockedWords").Get<string[]>() ?? Array.Empty<string>();
        if (words.Length == 0) return null;
        var haystack = Normalize(string.Join(" ", texts.Where(t => t != null)));
        foreach (var w in words.Where(w => !string.IsNullOrWhiteSpace(w)))
        {
            var needle = Normalize(w);
            // Palavra inteira, para não bloquear palavras que apenas contêm o termo
            if (System.Text.RegularExpressions.Regex.IsMatch(haystack, $@"\b{System.Text.RegularExpressions.Regex.Escape(needle)}\b"))
                return w;
        }
        return null;
    }

    private static string Normalize(string s)
    {
        var d = s.ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(d.Length);
        foreach (var c in d)
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) sb.Append(c);
        return sb.ToString();
    }

    /// <summary>
    /// Quantas cifras/playlists a conta CRIOU nas últimas 24 horas, inclusive as que já apagou.
    /// Conta os registros de criação (UsageEvent) e, para o que foi criado antes de eles existirem, o que ainda está no ar.
    /// </summary>
    private async Task<int> CreatedInLastDayAsync(string userId, string kind)
    {
        var since = DateTime.UtcNow.AddDays(-1);
        var events = await _context.UsageEvents.CountAsync(e => e.UserId == userId && e.Kind == kind && e.CreatedAt >= since);
        var existing = kind == "music"
            ? await _context.Musics.CountAsync(m => m.AuthorId == userId && m.CreatedAt >= since)
            : await _context.Playlists.CountAsync(p => p.AuthorId == userId && p.CreatedAt >= since);
        return Math.Max(events, existing);
    }

    /// <summary>Anota a criação. Chame antes do SaveChanges da cifra/playlist: os dois são gravados juntos.</summary>
    public void RecordCreation(string userId, string kind) => _context.UsageEvents.Add(new UsageEvent { UserId = userId, Kind = kind });

    /// <summary>Apaga os registros de criação com mais de 3 dias (de vez em quando, para não pesar em toda chamada).</summary>
    private async Task PurgeOldUsageAsync()
    {
        if (Random.Shared.Next(50) != 0) return;
        var cutoff = DateTime.UtcNow.AddDays(-3);
        await _context.UsageEvents.Where(e => e.CreatedAt < cutoff).ExecuteDeleteAsync();
    }

    /// <summary>Verifica o limite diário de criação de cifras. Retorna mensagem de erro ou null.</summary>
    public async Task<string?> CheckMusicQuotaAsync(ApplicationUser user, bool isAdmin)
    {
        if (isAdmin) return null;
        await PurgeOldUsageAsync();
        var count = await CreatedInLastDayAsync(user.Id, "music");
        var isNew = user.CreatedAt > DateTime.UtcNow.AddDays(-1);
        var max = isNew ? MaxMusicsPerDayNewAccount : MaxMusicsPerDay;
        return count >= max
            ? $"Limite de {max} cifras por dia atingido{(isNew ? " (contas novas têm limite menor nas primeiras 24h)" : "")}. Tente novamente mais tarde."
            : null;
    }

    public async Task<string?> CheckPlaylistQuotaAsync(string userId, bool isAdmin)
    {
        if (isAdmin) return null;
        var count = await CreatedInLastDayAsync(userId, "playlist");
        return count >= MaxPlaylistsPerDay ? $"Limite de {MaxPlaylistsPerDay} playlists por dia atingido." : null;
    }

    /// <summary>
    /// Registra uma visualização e incrementa o contador apenas se esta pessoa não viu
    /// a cifra nas últimas 6 horas. O autor não conta visualizações das próprias cifras.
    /// </summary>
    public async Task RegisterViewAsync(Music music, ClaimsPrincipal user, HttpContext http)
    {
        var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId != null && userId == music.AuthorId) return;

        // Robôs conhecidos não contam
        var ua = http.Request.Headers.UserAgent.ToString();
        if (string.IsNullOrEmpty(ua) || System.Text.RegularExpressions.Regex.IsMatch(ua, "bot|crawl|spider|slurp|preview|curl|wget|python|headless", System.Text.RegularExpressions.RegexOptions.IgnoreCase))
            return;

        // Visitante sem conta: pelo IP. Antes entrava também o user-agent, e quem trocava esse texto a cada pedido
        // conseguia uma visualização nova a cada vez (dava para inflar o ranking "Em alta" com um IP só).
        var viewerKey = userId ?? "anon:" + Hash(ClientIp.Get(http));
        var since = DateTime.UtcNow.AddHours(-6);
        var seen = await _context.MusicViews.AnyAsync(v => v.MusicId == music.Id && v.ViewerKey == viewerKey && v.ViewedAt >= since);
        if (seen) return;

        _context.MusicViews.Add(new MusicView { MusicId = music.Id, ViewerKey = viewerKey, ViewedAt = DateTime.UtcNow });
        music.Views++;
        await _context.SaveChangesAsync();
    }

    private static string Hash(string s) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)))[..24];

    public void Log(ClaimsPrincipal admin, string action, string targetType, string targetId, string? label, string? reason)
    {
        _context.ModerationLogs.Add(new ModerationLog
        {
            AdminId = admin.FindFirstValue(ClaimTypes.NameIdentifier) ?? "",
            AdminName = admin.FindFirstValue(ClaimTypes.Name) ?? "",
            Action = action,
            TargetType = targetType,
            TargetId = targetId,
            TargetLabel = label,
            Reason = reason,
            CreatedAt = DateTime.UtcNow,
        });
    }
}
