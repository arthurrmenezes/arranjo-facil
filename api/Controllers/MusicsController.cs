using ArranjoFacil.API.Data;
using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class MusicsController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;

    public MusicsController(ApplicationDbContext context, UserManager<ApplicationUser> userManager)
    {
        _context = context;
        _userManager = userManager;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<Music>>> GetMusics(
        [FromQuery] string? search,
        [FromQuery] string? filter, // all, mine, favorites
        [FromQuery] string? category, // Sertanejo, Gospel, etc.
        [FromQuery] string? sort, // recent, oldest, popular, az, za
        [FromQuery] int page = 1,
        [FromQuery] int limit = 10)
    {
        var query = _context.Musics
            .Include(c => c.Author)
            .AsQueryable();

        // Search
        if (!string.IsNullOrEmpty(search))
        {
            query = query.Where(c => c.Title.ToLower().Contains(search.ToLower()) || 
                                     c.Artist.ToLower().Contains(search.ToLower()));
        }

        // Filter
        if (filter == "mine")
        {
            var userId = _userManager.GetUserId(User);
            if (userId == null) return Unauthorized();
            query = query.Where(c => c.AuthorId == userId);
        }
        else if (filter == "favorites")
        {
            var userId = _userManager.GetUserId(User);
            if (userId == null) return Unauthorized();
            query = query.Where(c => c.FavoritedBy.Any(u => u.Id == userId));
        }
        else
        {
            // Default: Show only public musics
            query = query.Where(c => c.Visibility == "public");
        }

        // Category Filter
        if (!string.IsNullOrEmpty(category) && category != "Todas")
        {
            query = query.Where(c => c.Category == category);
        }

        // Sort
        query = sort switch
        {
            "oldest" => query.OrderBy(c => c.CreatedAt),
            "popular" => query.OrderByDescending(c => c.Likes),
            "az" => query.OrderBy(c => c.Title),
            "za" => query.OrderByDescending(c => c.Title),
            _ => query.OrderByDescending(c => c.CreatedAt)
        };

        // Pagination
        var total = await query.CountAsync();
        var musics = await query
            .Skip((page - 1) * limit)
            .Take(limit)
            .ToListAsync();

        Response.Headers.Append("X-Total-Count", total.ToString());

        return Ok(musics);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<Music>> GetMusic(Guid id)
    {
        var music = await _context.Musics
            .Include(c => c.Author)
            .FirstOrDefaultAsync(c => c.Id == id);

        if (music == null)
        {
            return NotFound();
        }

        return music;
    }

    [HttpPost]
    [Authorize]
    public async Task<ActionResult<Music>> CreateMusic(Music music)
    {
        var userId = _userManager.GetUserId(User);
        music.AuthorId = userId!;
        music.CreatedAt = DateTime.UtcNow;
        music.UpdatedAt = DateTime.UtcNow;

        _context.Musics.Add(music);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetMusic), new { id = music.Id }, music);
    }

    [HttpPut("{id}")]
    [Authorize]
    public async Task<IActionResult> UpdateMusic(Guid id, Music music)
    {
        if (id != music.Id)
        {
            return BadRequest();
        }

        var userId = _userManager.GetUserId(User);
        var existingMusic = await _context.Musics.FindAsync(id);

        if (existingMusic == null) return NotFound();
        if (existingMusic.AuthorId != userId) return Forbid();

        existingMusic.Title = music.Title;
        existingMusic.Artist = music.Artist;
        existingMusic.Content = music.Content;
        existingMusic.OriginalKey = music.OriginalKey;
        existingMusic.Category = music.Category;
        existingMusic.Visibility = music.Visibility;
        existingMusic.UpdatedAt = DateTime.UtcNow;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!MusicExists(id))
            {
                return NotFound();
            }
            else
            {
                throw;
            }
        }

        return NoContent();
    }

    [HttpDelete("{id}")]
    [Authorize]
    public async Task<IActionResult> DeleteMusic(Guid id)
    {
        var music = await _context.Musics.FindAsync(id);
        if (music == null)
        {
            return NotFound();
        }

        var userId = _userManager.GetUserId(User);
        if (music.AuthorId != userId) return Forbid();

        _context.Musics.Remove(music);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    [HttpPost("{id}/favorite")]
    [Authorize]
    public async Task<IActionResult> ToggleFavorite(Guid id)
    {
        var userId = _userManager.GetUserId(User);
        var user = await _context.Users
            .Include(u => u.FavoriteMusics)
            .FirstOrDefaultAsync(u => u.Id == userId);

        var music = await _context.Musics.FindAsync(id);

        if (user == null || music == null) return NotFound();

        if (user.FavoriteMusics.Any(c => c.Id == id))
        {
            user.FavoriteMusics.Remove(music);
            music.Favorites--;
        }
        else
        {
            user.FavoriteMusics.Add(music);
            music.Favorites++;
        }

        await _context.SaveChangesAsync();
        return Ok(new { isFavorited = user.FavoriteMusics.Any(c => c.Id == id), favoritesCount = music.Favorites });
    }

    private bool MusicExists(Guid id)
    {
        return _context.Musics.Any(e => e.Id == id);
    }
}
