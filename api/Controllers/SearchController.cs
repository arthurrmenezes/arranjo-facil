using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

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
        // Para músicas e playlists: sem maiúsculas e sem acentos ("nao" acha "Não")
        var term = SearchIndex.Fold(q);
        if (term.Length == 0) return Ok(new SearchResponseDto());
        var now = DateTimeOffset.UtcNow;

        // Título e artista valem mais que um verso da letra: pega os mais vistos e reordena na memória
        var candidates = await _context.Musics
            .Include(m => m.Author)
            .Where(m => m.Visibility == "public" && !m.IsHidden && m.SearchText.Contains(term))
            .OrderByDescending(m => m.Views)
            .Take(60)
            .ToListAsync();
        var musics = candidates
            .OrderByDescending(m => SearchIndex.MatchesTitleOrArtist(m, term))
            .ThenByDescending(m => m.Views)
            .Take(20)
            .ToList();

        var playlists = await PlaylistsController.ProjectSummary(_context.Playlists
                .Where(p => p.Visibility == "public" && !p.IsHidden && p.SearchText.Contains(term))
                .OrderByDescending(p => p.Favorites)
                .Take(20),
                User.FindFirstValue(ClaimTypes.NameIdentifier), User.IsInRole(Roles.Admin))
            .ToListAsync();

        // Usuários banidos não aparecem na busca; email nunca é exposto
        var users = await _context.Users
            .Where(u => !(u.BannedAt != null && u.LockoutEnd != null && u.LockoutEnd > now) &&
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
            Musics = musics.Select(m =>
            {
                var dto = MusicDto.From(m, includeContent: false);
                // Achou pela letra (não pelo título/artista)? Mostra o verso
                if (!SearchIndex.MatchesTitleOrArtist(m, term)) dto.Snippet = SearchIndex.Snippet(m.Content, term);
                return dto;
            }).ToList(),
            Playlists = playlists,
            Users = users
        });
    }
}
