using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ArranjoFacil.API.Models;

public class Music
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public string Title { get; set; } = string.Empty;

    [Required]
    public string Artist { get; set; } = string.Empty;

    [Required]
    public string Content { get; set; } = string.Empty;

    public string OriginalKey { get; set; } = "C";
    public string Tuning { get; set; } = "E A D G B E";

    public string Category { get; set; } = "Outros"; // Sertanejo, Gospel, MPB, Rock, Pop, Pagode, Samba, Forró, Outros

    public string Visibility { get; set; } = "public"; // public, private

    /// <summary>Casa do capotraste com que os acordes escritos são tocados (0 = sem capo).</summary>
    public int Capo { get; set; }

    /// <summary>Andamento em batidas por minuto, para o metrônomo do modo palco.</summary>
    public int? Bpm { get; set; }

    /// <summary>Link de referência para ouvir a música (YouTube, Spotify...).</summary>
    [MaxLength(500)]
    public string? ReferenceUrl { get; set; }

    public List<string> Tags { get; set; } = new();

    /// <summary>Texto para busca (título, artista, tags e letra, em minúsculas e sem acento). Mantido pelo ApplicationDbContext.</summary>
    public string SearchText { get; set; } = string.Empty;

    public int Likes { get; set; }
    public int Favorites { get; set; }
    public int Views { get; set; }

    // Moderação: oculta do público sem apagar
    public bool IsHidden { get; set; }
    public string? HiddenReason { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    // Foreign Key
    public string AuthorId { get; set; } = string.Empty;

    [ForeignKey("AuthorId")]
    public virtual ApplicationUser? Author { get; set; }

    public virtual ICollection<ApplicationUser> FavoritedBy { get; set; } = new List<ApplicationUser>();
    public virtual ICollection<Playlist> Playlists { get; set; } = new List<Playlist>();
}
