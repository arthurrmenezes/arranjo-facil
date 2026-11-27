using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ArranjoFacil.API.Models;

public class Playlist
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public string Title { get; set; } = string.Empty;

    public string? Description { get; set; }

    public string? Cover { get; set; }

    public string Visibility { get; set; } = "public";

    public int Likes { get; set; }

    /// <summary>Texto para busca (título e descrição, em minúsculas e sem acento). Mantido pelo ApplicationDbContext.</summary>
    public string SearchText { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    // Foreign Key
    public string AuthorId { get; set; } = string.Empty;

    [ForeignKey("AuthorId")]
    public virtual ApplicationUser? Author { get; set; }

    public virtual ICollection<Music> Musics { get; set; } = new List<Music>();
    public virtual ICollection<ApplicationUser> FavoritedBy { get; set; } = new List<ApplicationUser>();
    public int Favorites { get; set; }

    // Moderação: oculta do público sem apagar
    public bool IsHidden { get; set; }
    public string? HiddenReason { get; set; }

    public virtual ICollection<PlaylistTrack> Tracks { get; set; } = new List<PlaylistTrack>();
}
