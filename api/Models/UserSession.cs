namespace ArranjoFacil.API.Models;

/// <summary>
/// Sessão de login de um aparelho. Cada aparelho tem a sua, então entrar no computador
/// não derruba o celular. O refresh token nunca é guardado puro: só o hash SHA-256.
/// </summary>
public class UserSession
{
    public Guid Id { get; set; }

    public string UserId { get; set; } = string.Empty;
    public ApplicationUser? User { get; set; }

    /// <summary>Hash do refresh token atual.</summary>
    public string TokenHash { get; set; } = string.Empty;

    /// <summary>
    /// Hash do token anterior, aceito por alguns segundos após a troca (duas abas renovando juntas).
    /// Fora desse prazo, reapresentar o token anterior indica roubo e encerra a sessão.
    /// </summary>
    public string? PreviousTokenHash { get; set; }
    public DateTime? PreviousValidUntil { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime LastUsedAt { get; set; } = DateTime.UtcNow;
    /// <summary>Validade deslizante: renovada a cada uso.</summary>
    public DateTime ExpiresAt { get; set; }

    /// <summary>Navegador/aparelho, para a lista de sessões.</summary>
    public string? UserAgent { get; set; }

    public DateTime? RevokedAt { get; set; }
    public string? RevokedReason { get; set; }
}
