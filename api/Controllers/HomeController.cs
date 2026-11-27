using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace ArranjoFacil.API.Controllers;

/// <summary>
/// Tudo que a página inicial precisa em uma única chamada, com cache de 60s em memória
/// (os rankings não precisam ser em tempo real).
/// </summary>
[ApiController]
[Route("api/home")]
public class HomeController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly IMemoryCache _cache;

    public HomeController(ApplicationDbContext context, IMemoryCache cache)
    {
        _context = context;
        _cache = cache;
    }

    public class HomeDto
    {
        /// <summary>Em alta (mesmo ranking do Top 100, primeiras posições).</summary>
        public List<MusicDto> TopMusics { get; set; } = new();
        /// <summary>Mais tocadas de todos os tempos (top 10).</summary>
        public List<MusicDto> AllTimeMusics { get; set; } = new();
        public List<PlaylistDto> TopPlaylists { get; set; } = new();
        public List<UserDto> TopUsers { get; set; } = new();
    }

    [HttpGet]
    [ResponseCache(Duration = 60, Location = ResponseCacheLocation.Any)]
    public async Task<ActionResult<HomeDto>> Get()
    {
        var data = await _cache.GetOrCreateAsync("home", async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(60);
            var now = DateTimeOffset.UtcNow;

            var trending = await MusicRanking.TrendingAsync(_context, 5);
            var allTime = await MusicRanking.AllTimeAsync(_context, 10);

            var playlists = await PlaylistsController.ProjectSummary(_context.Playlists.AsNoTracking()
                    .Where(p => p.Visibility == "public" && !p.IsHidden)
                    .OrderByDescending(p => p.Likes).ThenByDescending(p => p.Favorites).Take(5),
                viewerId: null, isAdmin: false) // a home é igual para todos (fica em cache): só o que é público
                .ToListAsync();

            var users = await _context.Users.AsNoTracking()
                .Where(u => !(u.BannedAt != null && u.LockoutEnd != null && u.LockoutEnd > now))
                .OrderByDescending(u => u.Followers.Count).Take(5)
                .Select(u => new UserDto
                {
                    Id = u.Id, Name = u.Name, Username = u.UserName ?? "", Avatar = u.Avatar,
                    Followers = u.Followers.Count, Following = u.Following.Count,
                })
                .ToListAsync();

            return new HomeDto { TopMusics = trending, AllTimeMusics = allTime, TopPlaylists = playlists, TopUsers = users };
        });

        return data!;
    }
}
