using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ArranjoFacil.API.Models;

public class FeedPost
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public string Content { get; set; } = string.Empty;

    public string? MediaUrl { get; set; }
    public string? MediaType { get; set; } // image, video, audio

    public Guid? RelatedMusicId { get; set; }
    [ForeignKey("RelatedMusicId")]
    public virtual Music? RelatedMusic { get; set; }

    public Guid? RelatedPlaylistId { get; set; }
    [ForeignKey("RelatedPlaylistId")]
    public virtual Playlist? RelatedPlaylist { get; set; }

    public int Likes { get; set; }
    public int CommentsCount { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Foreign Key
    public string AuthorId { get; set; } = string.Empty;

    [ForeignKey("AuthorId")]
    public virtual ApplicationUser? Author { get; set; }

    public virtual ICollection<Comment> Comments { get; set; } = new List<Comment>();
}
