using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SearchController : ControllerBase
{
    private readonly ApplicationDbContext _context;

    public SearchController(ApplicationDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<SearchResponseDto>> Search([FromQuery] string q)
    {
        if (string.IsNullOrWhiteSpace(q)) return Ok(new SearchResponseDto());

        var query = q.Trim().ToLower();
        var now = DateTimeOffset.UtcNow;

        var musics = await _context.Musics
            .Include(m => m.Author)
            .Where(m => m.Visibility == "public" && !m.IsHidden &&
                       (m.Title.ToLower().Contains(query) ||
                        m.Artist.ToLower().Contains(query) ||
                        m.Category.ToLower().Contains(query) ||
                        m.Tags.Any(t => t.ToLower().Contains(query))))
            .OrderByDescending(m => m.Views)
            .Take(20)
            .ToListAsync();

        var playlists = await PlaylistsController.ProjectSummary(_context.Playlists
                .Where(p => p.Visibility == "public" && !p.IsHidden &&
                           (p.Title.ToLower().Contains(query) ||
                            (p.Description != null && p.Description.ToLower().Contains(query))))
                .OrderByDescending(p => p.Favorites)
                .Take(20))
            .ToListAsync();

        // Usuários banidos não aparecem na busca; email nunca é exposto
        var users = await _context.Users
            .Where(u => !(u.LockoutEnd != null && u.LockoutEnd > now) &&
                        (u.Name.ToLower().Contains(query) ||
                        (u.UserName != null && u.UserName.ToLower().Contains(query))))
            .OrderByDescending(u => u.Followers.Count)
            .Take(20)
            .Select(u => new UserDto
            {
                Id = u.Id,
                Name = u.Name,
                Username = u.UserName!,
                Avatar = u.Avatar,
                Followers = u.Followers.Count
            })
            .ToListAsync();

        return Ok(new SearchResponseDto
        {
            Musics = musics.Select(m => MusicDto.From(m, includeContent: false)).ToList(),
            Playlists = playlists,
            Users = users
        });
    }
}
