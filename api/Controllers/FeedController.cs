using ArranjoFacil.API.Data;
using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class FeedController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;

    public FeedController(ApplicationDbContext context, UserManager<ApplicationUser> userManager)
    {
        _context = context;
        _userManager = userManager;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<FeedPost>>> GetFeed()
    {
        return await _context.FeedPosts
            .Include(f => f.Author)
            .Include(f => f.RelatedMusic)
            .Include(f => f.RelatedPlaylist)
            .OrderByDescending(f => f.CreatedAt)
            .ToListAsync();
    }

    [HttpPost]
    [Authorize]
    public async Task<ActionResult<FeedPost>> CreatePost(FeedPost post)
    {
        var userId = _userManager.GetUserId(User);
        post.AuthorId = userId!;
        post.CreatedAt = DateTime.UtcNow;

        _context.FeedPosts.Add(post);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetFeed), new { id = post.Id }, post);
    }
    [HttpPost("{id}/like")]
    [Authorize]
    public async Task<ActionResult> ToggleLike(Guid id)
    {
        var userId = _userManager.GetUserId(User);
        var post = await _context.FeedPosts.FindAsync(id);

        if (post == null)
        {
            return NotFound();
        }

        var existingLike = await _context.PostLikes
            .FirstOrDefaultAsync(l => l.FeedPostId == id && l.UserId == userId);

        if (existingLike != null)
        {
            _context.PostLikes.Remove(existingLike);
            post.Likes--;
        }
        else
        {
            var like = new PostLike
            {
                FeedPostId = id,
                UserId = userId!
            };
            _context.PostLikes.Add(like);
            post.Likes++;
        }

        await _context.SaveChangesAsync();

        return Ok(new { likes = post.Likes, isLiked = existingLike == null });
    }

    [HttpPost("{id}/comments")]
    [Authorize]
    public async Task<ActionResult<Comment>> AddComment(Guid id, [FromBody] CommentDto dto)
    {
        var userId = _userManager.GetUserId(User);
        var post = await _context.FeedPosts.FindAsync(id);

        if (post == null)
        {
            return NotFound();
        }

        var comment = new Comment
        {
            Content = dto.Content,
            FeedPostId = id,
            AuthorId = userId!,
            CreatedAt = DateTime.UtcNow
        };

        _context.Comments.Add(comment);
        post.CommentsCount++;
        await _context.SaveChangesAsync();

        // Return the comment with author info
        var commentWithAuthor = await _context.Comments
            .Include(c => c.Author)
            .FirstOrDefaultAsync(c => c.Id == comment.Id);

        return Ok(commentWithAuthor);
    }
}

public class CommentDto
{
    public string Content { get; set; } = string.Empty;
}
