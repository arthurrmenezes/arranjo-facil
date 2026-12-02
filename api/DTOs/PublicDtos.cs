using System.ComponentModel.DataAnnotations;
using ArranjoFacil.API.Models;

namespace ArranjoFacil.API.DTOs;

/// <summary>Dados públicos de um usuário (sem email nem nada sensível).</summary>
public class PublicUserDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string? Avatar { get; set; }

    public static PublicUserDto? From(ApplicationUser? u) => u == null ? null : new()
    {
        Id = u.Id,
        Name = u.Name,
        Username = u.UserName ?? string.Empty,
        Avatar = u.Avatar,
    };
}

public class MusicDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Artist { get; set; } = string.Empty;
    public string? Content { get; set; }
    public string OriginalKey { get; set; } = string.Empty;
    public string Tuning { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Visibility { get; set; } = string.Empty;
    public List<string> Tags { get; set; } = new();
    public int Capo { get; set; }
    public int? Bpm { get; set; }
    public string? ReferenceUrl { get; set; }
    public int Likes { get; set; }
    public int Favorites { get; set; }
    public int Views { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public string AuthorId { get; set; } = string.Empty;
    public PublicUserDto? Author { get; set; }

    public bool IsHidden { get; set; }
    public string? HiddenReason { get; set; }

    /// <summary>Só na busca: o verso da letra que contém o trecho buscado (quando o título e o artista não bastam).</summary>
    public string? Snippet { get; set; }

    // Preenchidos apenas quando a música vem dentro de uma playlist
    public int? Position { get; set; }
    public string? PlaylistKey { get; set; }

    public static MusicDto From(Music m, bool includeContent = true) => new()
    {
        Id = m.Id,
        Title = m.Title,
        Artist = m.Artist,
        Content = includeContent ? m.Content : null,
        OriginalKey = m.OriginalKey,
        Tuning = m.Tuning,
        Category = m.Category,
        Visibility = m.Visibility,
        Tags = m.Tags,
        Capo = m.Capo,
        Bpm = m.Bpm,
        ReferenceUrl = m.ReferenceUrl,
        Likes = m.Likes,
        Favorites = m.Favorites,
        Views = m.Views,
        CreatedAt = m.CreatedAt,
        UpdatedAt = m.UpdatedAt,
        AuthorId = m.AuthorId,
        Author = PublicUserDto.From(m.Author),
        IsHidden = m.IsHidden,
        HiddenReason = m.HiddenReason,
    };
}

public class PlaylistDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Cover { get; set; }
    public string Visibility { get; set; } = string.Empty;
    public int Likes { get; set; }
    public int Favorites { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public string AuthorId { get; set; } = string.Empty;
    public PublicUserDto? Author { get; set; }
    public int MusicsCount { get; set; }
    /// <summary>Ids das músicas (leve; usado para saber se uma música já está na playlist).</summary>
    public List<Guid> MusicIds { get; set; } = new();
    /// <summary>Músicas completas e ordenadas — só no detalhe da playlist.</summary>
    public List<MusicDto>? Musics { get; set; }
    public List<PublicUserDto>? FavoritedBy { get; set; }
}

public class SaveMusicDto
{
    [Required, MaxLength(200)] public string Title { get; set; } = string.Empty;
    [Required, MaxLength(200)] public string Artist { get; set; } = string.Empty;
    [Required, MaxLength(50000)] public string Content { get; set; } = string.Empty;
    [MaxLength(8)] public string OriginalKey { get; set; } = "C";
    [MaxLength(50)] public string Tuning { get; set; } = "E A D G B E";
    [MaxLength(50)] public string Category { get; set; } = "Outros";
    public string Visibility { get; set; } = "public";
    public List<string>? Tags { get; set; }
    [Range(0, 11)] public int Capo { get; set; }
    [Range(30, 300)] public int? Bpm { get; set; }
    [MaxLength(500)] public string? ReferenceUrl { get; set; }
}

public class SavePlaylistDto
{
    [Required, MaxLength(150)] public string Title { get; set; } = string.Empty;
    [MaxLength(1000)] public string? Description { get; set; }
    public string Visibility { get; set; } = "public";
    /// <summary>URL de imagem enviada via /api/images; null = não altera, "" = remove.</summary>
    public string? Cover { get; set; }
}

public class ReorderTracksDto
{
    /// <summary>Ids das músicas na nova ordem.</summary>
    public List<Guid> MusicIds { get; set; } = new();
}

public class SetTrackKeyDto
{
    /// <summary>Tom para tocar na playlist; nulo/vazio volta ao tom original.</summary>
    [MaxLength(8)] public string? Key { get; set; }
}

public class CreateReportDto
{
    [Required] public string TargetType { get; set; } = string.Empty;
    [Required] public string TargetId { get; set; } = string.Empty;
    [Required] public string Reason { get; set; } = string.Empty;
    [MaxLength(1000)] public string? Details { get; set; }
}
