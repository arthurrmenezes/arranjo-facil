using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ArranjoFacil.API.Models;

public class Comment
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public string Content { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Foreign Keys
    public string AuthorId { get; set; } = string.Empty;
    [ForeignKey("AuthorId")]
    public virtual ApplicationUser? Author { get; set; }

    public Guid FeedPostId { get; set; }
    [ForeignKey("FeedPostId")]
    public virtual FeedPost? FeedPost { get; set; }
}
