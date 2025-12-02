using ArranjoFacil.API.Data;
using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class PlaylistsController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;

    public PlaylistsController(ApplicationDbContext context, UserManager<ApplicationUser> userManager)
    {
        _context = context;
        _userManager = userManager;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<Playlist>>> GetPlaylists(
        [FromQuery] int limit = 10,
        [FromQuery] string? filter = null,
        [FromQuery] string? sort = null,
        [FromQuery] string? search = null)
    {
        var query = _context.Playlists
            .Include(p => p.Author)
            .Include(p => p.Musics)
            .AsQueryable();

        // Search
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.ToLower();
            query = query.Where(p => p.Title.ToLower().Contains(s) || 
                                   (p.Description != null && p.Description.ToLower().Contains(s)));
        }

        // Filter
        if (filter == "mine")
        {
            var userId = _userManager.GetUserId(User);
            if (userId == null) return Unauthorized();
            query = query.Where(p => p.AuthorId == userId);
        }
        else if (filter == "favorites")
        {
            var userId = _userManager.GetUserId(User);
            if (userId == null) return Unauthorized();
            query = query.Where(p => p.FavoritedBy.Any(u => u.Id == userId) && (p.Visibility == "public" || p.AuthorId == userId));
        }
        else if (filter == "library")
        {
            var userId = _userManager.GetUserId(User);
            if (userId == null) return Unauthorized();
            // Library = Mine + Favorites
            query = query.Where(p => p.AuthorId == userId || (p.FavoritedBy.Any(u => u.Id == userId) && p.Visibility == "public"));
        }
        else
        {
            // Default: Show only public playlists
            query = query.Where(p => p.Visibility == "public");
        }

        // Sort
        switch (sort)
        {
            case "popular":
                query = query.OrderByDescending(p => p.Likes).ThenByDescending(p => p.Favorites);
                break;
            case "favorites":
                query = query.OrderByDescending(p => p.Favorites);
                break;
            case "oldest":
                query = query.OrderBy(p => p.CreatedAt);
                break;
            case "a-z":
                query = query.OrderBy(p => p.Title);
                break;
            case "z-a":
                query = query.OrderByDescending(p => p.Title);
                break;
            case "newest":
            default:
                query = query.OrderByDescending(p => p.CreatedAt);
                break;
        }

        return await query.Take(limit).ToListAsync();
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<Playlist>> GetPlaylist(Guid id)
    {
        var playlist = await _context.Playlists
            .Include(p => p.Author)
            .Include(p => p.Musics)
            .ThenInclude(t => t.Author)
            .Include(p => p.FavoritedBy)
            .FirstOrDefaultAsync(p => p.Id == id);

        if (playlist == null)
        {
            return NotFound();
        }

        return playlist;
    }

    [HttpPost]
    [Authorize]
    public async Task<ActionResult<Playlist>> CreatePlaylist(Playlist playlist)
    {
        var userId = _userManager.GetUserId(User);
        playlist.AuthorId = userId!;
        playlist.CreatedAt = DateTime.UtcNow;
        playlist.UpdatedAt = DateTime.UtcNow;

        _context.Playlists.Add(playlist);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetPlaylist), new { id = playlist.Id }, playlist);
    }

    [HttpDelete("{id}")]
    [Authorize]
    public async Task<IActionResult> DeletePlaylist(Guid id)
    {
        var playlist = await _context.Playlists.FindAsync(id);
        if (playlist == null)
        {
            return NotFound();
        }

        var userId = _userManager.GetUserId(User);
        if (playlist.AuthorId != userId) return Forbid();

        _context.Playlists.Remove(playlist);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    [HttpPut("{id}")]
    [Authorize]
    public async Task<IActionResult> UpdatePlaylist(Guid id, UpdatePlaylistDto playlistDto)
    {
        var existingPlaylist = await _context.Playlists.FindAsync(id);
        if (existingPlaylist == null)
        {
            return NotFound();
        }

        var userId = _userManager.GetUserId(User);
        if (existingPlaylist.AuthorId != userId)
        {
            return Forbid();
        }

        existingPlaylist.Title = playlistDto.Title;
        existingPlaylist.Description = playlistDto.Description;
        existingPlaylist.Visibility = playlistDto.Visibility;
        existingPlaylist.UpdatedAt = DateTime.UtcNow;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            if (!PlaylistExists(id))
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

    private bool PlaylistExists(Guid id)
    {
        return _context.Playlists.Any(e => e.Id == id);
    }

    [HttpPost("{id}/musics/{musicId}")]
    [Authorize]
    public async Task<IActionResult> AddTrack(Guid id, Guid musicId)
    {
        var playlist = await _context.Playlists.Include(p => p.Musics).FirstOrDefaultAsync(p => p.Id == id);
        var music = await _context.Musics.FindAsync(musicId);

        if (playlist == null || music == null) return NotFound();

        var userId = _userManager.GetUserId(User);
        if (playlist.AuthorId != userId) return Forbid();

        if (!playlist.Musics.Any(t => t.Id == musicId))
        {
            playlist.Musics.Add(music);
            await _context.SaveChangesAsync();
        }

        return Ok(playlist);
    }

    [HttpPost("{id}/favorite")]
    [Authorize]
    public async Task<IActionResult> ToggleFavorite(Guid id)
    {
        var userId = _userManager.GetUserId(User);
        var user = await _context.Users
            .Include(u => u.FavoritePlaylists)
            .FirstOrDefaultAsync(u => u.Id == userId);

        var playlist = await _context.Playlists.FindAsync(id);

        if (user == null || playlist == null) return NotFound();

        if (user.FavoritePlaylists.Any(p => p.Id == id))
        {
            user.FavoritePlaylists.Remove(playlist);
            playlist.Favorites--;
        }
        else
        {
            user.FavoritePlaylists.Add(playlist);
            playlist.Favorites++;
        }

        await _context.SaveChangesAsync();
        return Ok(new { isFavorited = user.FavoritePlaylists.Any(p => p.Id == id), favoritesCount = playlist.Favorites });
    }

    [HttpDelete("{id}/musics/{musicId}")]
    [Authorize]
    public async Task<IActionResult> RemoveTrack(Guid id, Guid musicId)
    {
        var playlist = await _context.Playlists.Include(p => p.Musics).FirstOrDefaultAsync(p => p.Id == id);
        
        if (playlist == null) return NotFound();

        var userId = _userManager.GetUserId(User);
        if (playlist.AuthorId != userId) return Forbid();

        var track = playlist.Musics.FirstOrDefault(t => t.Id == musicId);
        if (track != null)
        {
            playlist.Musics.Remove(track);
            await _context.SaveChangesAsync();
        }

        return Ok(playlist);
    }
}
