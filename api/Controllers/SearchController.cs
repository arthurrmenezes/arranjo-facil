using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SearchController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;

    public SearchController(ApplicationDbContext context, UserManager<ApplicationUser> userManager)
    {
        _context = context;
        _userManager = userManager;
    }

    [HttpGet]
    public async Task<ActionResult<SearchResponseDto>> Search([FromQuery] string q)
    {
        if (string.IsNullOrWhiteSpace(q))
        {
            return Ok(new SearchResponseDto());
        }

        var query = q.ToLower();

        // Search Musics
        var musics = await _context.Musics
            .Include(m => m.Author)
            .Where(m => m.Visibility == "public" && 
                       (m.Title.ToLower().Contains(query) || 
                        m.Artist.ToLower().Contains(query) ||
                        m.Category.ToLower().Contains(query) ||
                        m.Tags.Any(t => t.ToLower().Contains(query))))
            .OrderByDescending(m => m.Likes)
            .Take(20)
            .ToListAsync();

        // Search Playlists
        var playlists = await _context.Playlists
            .Include(p => p.Author)
            .Include(p => p.Musics)
            .Where(p => p.Visibility == "public" && 
                       (p.Title.ToLower().Contains(query) || 
                        (p.Description != null && p.Description.ToLower().Contains(query))))
            .OrderByDescending(p => p.Likes)
            .Take(20)
            .ToListAsync();

        // Search Users
        var users = await _userManager.Users
            .Include(u => u.Followers)
            .Where(u => u.Name.ToLower().Contains(query) || 
                        (u.UserName != null && u.UserName.ToLower().Contains(query)) ||
                        (u.Bio != null && u.Bio.ToLower().Contains(query)))
            .OrderByDescending(u => u.Followers.Count)
            .Take(20)
            .Select(u => new UserDto
            {
                Id = u.Id,
                Name = u.Name,
                Username = u.UserName!,
                Email = u.Email!,
                Avatar = u.Avatar,
                Followers = u.Followers.Count
            })
            .ToListAsync();

        return Ok(new SearchResponseDto
        {
            Musics = musics,
            Playlists = playlists,
            Users = users
        });
    }
}
