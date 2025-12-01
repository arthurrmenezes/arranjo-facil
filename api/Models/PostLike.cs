using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ArranjoFacil.API.Models;

public class PostLike
{
    [Key]
    public Guid Id { get; set; }

    public Guid FeedPostId { get; set; }
    [ForeignKey("FeedPostId")]
    public virtual FeedPost? FeedPost { get; set; }

    public string UserId { get; set; } = string.Empty;
    [ForeignKey("UserId")]
    public virtual ApplicationUser? User { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
