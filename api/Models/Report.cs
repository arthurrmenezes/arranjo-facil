using System.ComponentModel.DataAnnotations;

namespace ArranjoFacil.API.Models;

public static class ReportTargets
{
    public const string Music = "music";
    public const string Playlist = "playlist";
    public const string User = "user";
    public static readonly string[] All = { Music, Playlist, User };
}

public static class ReportReasons
{
    public static readonly string[] All = { "spam", "ofensivo", "direitos_autorais", "conteudo_falso", "assedio", "outro" };
}

/// <summary>Denúncia feita por um usuário sobre uma cifra, playlist ou perfil.</summary>
public class Report
{
    [Key]
    public Guid Id { get; set; }

    public string TargetType { get; set; } = ReportTargets.Music;
    public string TargetId { get; set; } = string.Empty;

    public string Reason { get; set; } = "outro";
    [MaxLength(1000)]
    public string? Details { get; set; }

    public string? ReporterId { get; set; }
    public ApplicationUser? Reporter { get; set; }

    /// <summary>open | resolved | dismissed</summary>
    public string Status { get; set; } = "open";
    public string? ResolutionNote { get; set; }
    public string? ResolvedById { get; set; }
    public DateTime? ResolvedAt { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
