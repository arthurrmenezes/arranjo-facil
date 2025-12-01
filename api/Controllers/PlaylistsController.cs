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
        [FromQuery] string sort = "recent")
    {
        var query = _context.Playlists
            .Include(p => p.Author)
            .Include(p => p.Musics)
            .AsQueryable();

        if (sort == "popular")
        {
            query = query.OrderByDescending(p => p.Likes);
        }
        else
        {
            query = query.OrderByDescending(p => p.CreatedAt);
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
