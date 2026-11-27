using System.Security.Cryptography;
using System.Text;
using ArranjoFacil.API.Data;
using ArranjoFacil.API.Models;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Services;

public enum RefreshResult { Ok, Invalid, Expired, Reused }

/// <summary>
/// Sessões de login por aparelho (refresh tokens com rotação).
/// - O token é aleatório (256 bits) e só o hash fica no banco.
/// - Cada renovação troca o token; o anterior vale por 60 s (abas abertas renovando juntas).
/// - Reapresentar um token antigo depois disso encerra a sessão (sinal de token roubado).
/// - Validade deslizante: a sessão dura enquanto o aparelho for usado ao menos a cada 30 dias.
/// </summary>
public class SessionService
{
    public static readonly TimeSpan SlidingLifetime = TimeSpan.FromDays(30);
    private static readonly TimeSpan AbsoluteLifetime = TimeSpan.FromDays(365);
    private static readonly TimeSpan ReuseGrace = TimeSpan.FromSeconds(60);

    private readonly ApplicationDbContext _context;

    public SessionService(ApplicationDbContext context)
    {
        _context = context;
    }

    public static string Hash(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    private static string NewToken() =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static string? ShortAgent(HttpContext? http)
    {
        var ua = http?.Request.Headers.UserAgent.ToString();
        return string.IsNullOrWhiteSpace(ua) ? null : ua.Length > 300 ? ua[..300] : ua;
    }

    /// <summary>Cria uma sessão nova para o aparelho e devolve o refresh token (mostrado uma única vez).</summary>
    public async Task<string> CreateAsync(string userId, HttpContext? http)
    {
        var token = NewToken();
        var now = DateTime.UtcNow;
        _context.UserSessions.Add(new UserSession
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            TokenHash = Hash(token),
            CreatedAt = now,
            LastUsedAt = now,
            ExpiresAt = now + SlidingLifetime,
            UserAgent = ShortAgent(http),
        });

        // Limpeza: remove sessões vencidas ou encerradas há mais de 30 dias deste usuário
        var cutoff = now.AddDays(-30);
        await _context.UserSessions
            .Where(s => s.UserId == userId && (s.ExpiresAt < now || (s.RevokedAt != null && s.RevokedAt < cutoff)))
            .ExecuteDeleteAsync();

        await _context.SaveChangesAsync();
        return token;
    }

    /// <summary>Troca o refresh token por um novo, estendendo a validade da sessão.</summary>
    public async Task<(RefreshResult result, string? userId, string? newToken)> RotateAsync(string token, HttpContext? http)
    {
        if (string.IsNullOrWhiteSpace(token) || token.Length > 200) return (RefreshResult.Invalid, null, null);

        var hash = Hash(token);
        var now = DateTime.UtcNow;

        var session = await _context.UserSessions.FirstOrDefaultAsync(s => s.TokenHash == hash);
        var viaPrevious = false;
        if (session == null)
        {
            session = await _context.UserSessions.FirstOrDefaultAsync(s => s.PreviousTokenHash == hash);
            if (session == null) return (RefreshResult.Invalid, null, null);

            if (session.PreviousValidUntil == null || session.PreviousValidUntil < now)
            {
                // Token antigo reapresentado fora do prazo: provável roubo. Encerra a sessão.
                if (session.RevokedAt == null)
                {
                    session.RevokedAt = now;
                    session.RevokedReason = "reuse";
                    await _context.SaveChangesAsync();
                }
                return (RefreshResult.Reused, session.UserId, null);
            }
            viaPrevious = true;
        }

        if (session.RevokedAt != null) return (RefreshResult.Invalid, session.UserId, null);
        if (session.ExpiresAt < now || session.CreatedAt + AbsoluteLifetime < now) return (RefreshResult.Expired, session.UserId, null);

        var newToken = NewToken();
        if (!viaPrevious)
        {
            session.PreviousTokenHash = session.TokenHash;
            session.PreviousValidUntil = now + ReuseGrace;
        }
        session.TokenHash = Hash(newToken);
        session.LastUsedAt = now;
        session.ExpiresAt = now + SlidingLifetime;
        session.UserAgent = ShortAgent(http) ?? session.UserAgent;
        await _context.SaveChangesAsync();

        return (RefreshResult.Ok, session.UserId, newToken);
    }

    /// <summary>Encerra a sessão deste aparelho (logout).</summary>
    public async Task RevokeAsync(string token, string reason = "logout")
    {
        if (string.IsNullOrWhiteSpace(token)) return;
        var hash = Hash(token);
        await _context.UserSessions
            .Where(s => (s.TokenHash == hash || s.PreviousTokenHash == hash) && s.RevokedAt == null)
            .ExecuteUpdateAsync(u => u.SetProperty(s => s.RevokedAt, DateTime.UtcNow).SetProperty(s => s.RevokedReason, reason));
    }

    /// <summary>Encerra todas as sessões do usuário (troca de senha, banimento, mudança de papel, "sair de todos").</summary>
    public Task<int> RevokeAllAsync(string userId, string reason) =>
        _context.UserSessions
            .Where(s => s.UserId == userId && s.RevokedAt == null)
            .ExecuteUpdateAsync(u => u.SetProperty(s => s.RevokedAt, DateTime.UtcNow).SetProperty(s => s.RevokedReason, reason));
}
