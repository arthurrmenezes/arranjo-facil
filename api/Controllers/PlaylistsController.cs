using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class PlaylistsController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ModerationService _moderation;
    private readonly KeyedLocks _locks;

    public PlaylistsController(ApplicationDbContext context, UserManager<ApplicationUser> userManager, ModerationService moderation, KeyedLocks locks)
    {
        _context = context;
        _userManager = userManager;
        _moderation = moderation;
        _locks = locks;
    }

    private bool IsAdmin => User.IsInRole(Roles.Admin);

    /// <summary>
    /// Capa: "" remove; senão só aceita imagem que o próprio usuário enviou ao site.
    /// Retorna (ok, valor). ok = false quando a imagem é de outra pessoa ou externa.
    /// </summary>
    private async Task<(bool ok, string? value)> ResolveCoverAsync(string cover, string userId)
    {
        if (string.IsNullOrWhiteSpace(cover)) return (true, null);
        return await ImagesController.IsImageOwnedByAsync(_context, cover, userId) ? (true, cover) : (false, null);
    }

    /// <summary>
    /// Projeção leve para listagens (sem conteúdo das cifras). A contagem e os ids das músicas seguem a MESMA regra do detalhe:
    /// quem olha só conta as músicas públicas e não ocultas, mais as suas próprias (o admin vê todas).
    /// Sem isso, uma playlist pública revelava os ids e a quantidade de músicas privadas do dono.
    /// </summary>
    internal static IQueryable<PlaylistDto> ProjectSummary(IQueryable<Playlist> q, string? viewerId, bool isAdmin) => q.Select(p => new PlaylistDto
    {
        Id = p.Id,
        Title = p.Title,
        Description = p.Description,
        Cover = p.Cover,
        Visibility = p.Visibility,
        Likes = p.Likes,
        Favorites = p.Favorites,
        CreatedAt = p.CreatedAt,
        UpdatedAt = p.UpdatedAt,
        AuthorId = p.AuthorId,
        Author = p.Author == null ? null : new PublicUserDto { Id = p.Author.Id, Name = p.Author.Name, Username = p.Author.UserName ?? "", Avatar = p.Author.Avatar },
        MusicsCount = p.Tracks.Count(t => t.Music != null && (isAdmin || t.Music.AuthorId == viewerId || (t.Music.Visibility == "public" && !t.Music.IsHidden))),
        MusicIds = p.Tracks
            .Where(t => t.Music != null && (isAdmin || t.Music.AuthorId == viewerId || (t.Music.Visibility == "public" && !t.Music.IsHidden)))
            .OrderBy(t => t.Position).ThenBy(t => t.AddedAt)
            .Select(t => t.MusicId).ToList(),
    });

    [HttpGet]
    public async Task<ActionResult<IEnumerable<PlaylistDto>>> GetPlaylists(
        [FromQuery] int limit = 10,
        [FromQuery] string? filter = null,
        [FromQuery] string? sort = null,
        [FromQuery] string? search = null,
        [FromQuery] string? authorId = null)
    {
        limit = Math.Clamp(limit, 1, 200);
        var query = _context.Playlists.AsQueryable();

        var term = SearchIndex.Fold(search);
        if (term.Length > 0)
            query = query.Where(p => p.SearchText.Contains(term));

        var userId = _userManager.GetUserId(User);
        if (filter is "mine" or "favorites" or "library" && userId == null) return Unauthorized();

        query = filter switch
        {
            "mine" => query.Where(p => p.AuthorId == userId),
            "favorites" => query.Where(p => p.FavoritedBy.Any(u => u.Id == userId) && !p.IsHidden && (p.Visibility == "public" || p.AuthorId == userId)),
            "library" => query.Where(p => p.AuthorId == userId || (p.FavoritedBy.Any(u => u.Id == userId) && p.Visibility == "public" && !p.IsHidden)),
            _ => query.Where(p => p.Visibility == "public" && !p.IsHidden),
        };

        if (!string.IsNullOrEmpty(authorId))
            query = query.Where(p => p.AuthorId == authorId);

        query = sort switch
        {
            "popular" => query.OrderByDescending(p => p.Likes).ThenByDescending(p => p.Favorites),
            "favorites" => query.OrderByDescending(p => p.Favorites),
            "oldest" => query.OrderBy(p => p.CreatedAt),
            // Sem diferenciar maiúsculas ("abc" não vai para o fim da lista)
            "a-z" or "az" => query.OrderBy(p => p.Title.ToLower()),
            "z-a" or "za" => query.OrderByDescending(p => p.Title.ToLower()),
            _ => query.OrderByDescending(p => p.CreatedAt),
        };

        return await ProjectSummary(query.Take(limit), userId, IsAdmin).ToListAsync();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PlaylistDto>> GetPlaylist(Guid id)
    {
        var playlist = await _context.Playlists
            .Include(p => p.Author)
            .Include(p => p.FavoritedBy)
            .Include(p => p.Tracks).ThenInclude(t => t.Music).ThenInclude(m => m!.Author)
            .AsSplitQuery()
            .FirstOrDefaultAsync(p => p.Id == id);

        if (playlist == null) return NotFound();

        var userId = _userManager.GetUserId(User);
        var isOwner = userId != null && playlist.AuthorId == userId;
        if (playlist.IsHidden && !isOwner && !IsAdmin) return NotFound();
        if (playlist.Visibility == "private" && !isOwner && !IsAdmin) return Forbid();

        // Músicas privadas/ocultas de outras pessoas não aparecem para quem não é o dono delas
        var tracks = playlist.Tracks
            .Where(t => t.Music != null)
            .Where(t => t.Music!.AuthorId == userId || IsAdmin || (t.Music.Visibility == "public" && !t.Music.IsHidden))
            .OrderBy(t => t.Position).ThenBy(t => t.AddedAt)
            .ToList();

        return new PlaylistDto
        {
            Id = playlist.Id,
            Title = playlist.Title,
            Description = playlist.Description,
            Cover = playlist.Cover,
            Visibility = playlist.Visibility,
            Likes = playlist.Likes,
            Favorites = playlist.Favorites,
            CreatedAt = playlist.CreatedAt,
            UpdatedAt = playlist.UpdatedAt,
            AuthorId = playlist.AuthorId,
            Author = PublicUserDto.From(playlist.Author),
            MusicsCount = tracks.Count,
            MusicIds = tracks.Select(t => t.MusicId).ToList(),
            Musics = tracks.Select(t =>
            {
                var dto = MusicDto.From(t.Music!);
                dto.Position = t.Position;
                dto.PlaylistKey = t.Key;
                return dto;
            }).ToList(),
            FavoritedBy = playlist.FavoritedBy.Select(u => PublicUserDto.From(u)!).ToList(),
        };
    }

    [HttpPost]
    [Authorize]
    [EnableRateLimiting("write")]
    public async Task<ActionResult<PlaylistDto>> CreatePlaylist(SavePlaylistDto dto)
    {
        var userId = _userManager.GetUserId(User)!;
        var visibility = ContentRules.NormalizeVisibility(dto.Visibility);
        if (visibility == null) return BadRequest(ContentRules.InvalidVisibilityMessage);

        // Um pedido por vez por usuário (veja MusicsController.CreateMusic)
        using var creationLock = await _locks.AcquireAsync("create:" + userId);

        var quota = await _moderation.CheckPlaylistQuotaAsync(userId, IsAdmin);
        if (quota != null) return StatusCode(429, quota);
        if (_moderation.FindBlockedWord(dto.Title, dto.Description) != null)
            return BadRequest("O conteúdo contém termos não permitidos pelas diretrizes da comunidade.");

        string? cover = null;
        if (dto.Cover != null)
        {
            var (ok, value) = await ResolveCoverAsync(dto.Cover, userId);
            if (!ok) return BadRequest("Envie a capa pelo botão de upload.");
            cover = value;
        }

        var playlist = new Playlist
        {
            Title = dto.Title.Trim(),
            Description = dto.Description,
            Visibility = visibility,
            AuthorId = userId,
            Cover = cover,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        _context.Playlists.Add(playlist);
        _moderation.RecordCreation(userId, "playlist"); // conta para o limite diário mesmo se a playlist for apagada depois
        await _context.SaveChangesAsync();

        var result = await ProjectSummary(_context.Playlists.Where(p => p.Id == playlist.Id), userId, IsAdmin).FirstAsync();
        result.Musics = new();
        return CreatedAtAction(nameof(GetPlaylist), new { id = playlist.Id }, result);
    }

    [HttpPut("{id:guid}")]
    [Authorize]
    public async Task<IActionResult> UpdatePlaylist(Guid id, SavePlaylistDto dto)
    {
        var playlist = await _context.Playlists.FindAsync(id);
        if (playlist == null) return NotFound();
        if (playlist.AuthorId != _userManager.GetUserId(User)) return Forbid();
        var visibility = ContentRules.NormalizeVisibility(dto.Visibility);
        if (visibility == null) return BadRequest(ContentRules.InvalidVisibilityMessage);
        if (_moderation.FindBlockedWord(dto.Title, dto.Description) != null)
            return BadRequest("O conteúdo contém termos não permitidos pelas diretrizes da comunidade.");

        playlist.Title = dto.Title.Trim();
        playlist.Description = dto.Description;
        playlist.Visibility = visibility;
        string? oldCover = null;
        if (dto.Cover != null && dto.Cover != playlist.Cover)
        {
            var (ok, value) = await ResolveCoverAsync(dto.Cover, playlist.AuthorId);
            if (!ok) return BadRequest("Envie a capa pelo botão de upload.");
            oldCover = playlist.Cover;
            playlist.Cover = value;
        }
        playlist.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        if (oldCover != null) await ImagesController.DeleteIfUnusedAsync(_context, oldCover);
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    [Authorize]
    public async Task<IActionResult> DeletePlaylist(Guid id)
    {
        var playlist = await _context.Playlists.FindAsync(id);
        if (playlist == null) return NotFound();
        if (playlist.AuthorId != _userManager.GetUserId(User)) return Forbid();

        _context.Playlists.Remove(playlist);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{id:guid}/musics/{musicId:guid}")]
    [Authorize]
    public async Task<ActionResult<PlaylistDto>> AddTrack(Guid id, Guid musicId)
    {
        var playlist = await _context.Playlists.Include(p => p.Tracks).FirstOrDefaultAsync(p => p.Id == id);
        var music = await _context.Musics.FindAsync(musicId);
        if (playlist == null || music == null) return NotFound();

        var userId = _userManager.GetUserId(User);
        if (playlist.AuthorId != userId) return Forbid();
        if (music.AuthorId != userId && (music.Visibility != "public" || music.IsHidden)) return Forbid();

        if (!playlist.Tracks.Any(t => t.MusicId == musicId))
        {
            var next = playlist.Tracks.Count == 0 ? 0 : playlist.Tracks.Max(t => t.Position) + 1;
            playlist.Tracks.Add(new PlaylistTrack { PlaylistId = id, MusicId = musicId, Position = next, AddedAt = DateTime.UtcNow });
            playlist.UpdatedAt = DateTime.UtcNow;
            try { await _context.SaveChangesAsync(); }
            catch (DbUpdateException ex) when (DbErrors.IsRaceConflict(ex))
            {
                // Outro pedido igual já adicionou a música: o resultado é o mesmo, então não é erro
                _context.ChangeTracker.Clear();
            }
        }

        return await GetPlaylist(id);
    }

    [HttpDelete("{id:guid}/musics/{musicId:guid}")]
    [Authorize]
    public async Task<ActionResult<PlaylistDto>> RemoveTrack(Guid id, Guid musicId)
    {
        var playlist = await _context.Playlists.Include(p => p.Tracks).FirstOrDefaultAsync(p => p.Id == id);
        if (playlist == null) return NotFound();
        if (playlist.AuthorId != _userManager.GetUserId(User)) return Forbid();

        var track = playlist.Tracks.FirstOrDefault(t => t.MusicId == musicId);
        if (track != null)
        {
            playlist.Tracks.Remove(track);
            // Recompacta as posições
            var i = 0;
            foreach (var t in playlist.Tracks.OrderBy(t => t.Position)) t.Position = i++;
            playlist.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
        }

        return await GetPlaylist(id);
    }

    /// <summary>Define a nova ordem das músicas.</summary>
    [HttpPut("{id:guid}/order")]
    [Authorize]
    public async Task<ActionResult<PlaylistDto>> Reorder(Guid id, ReorderTracksDto dto)
    {
        var playlist = await _context.Playlists.Include(p => p.Tracks).FirstOrDefaultAsync(p => p.Id == id);
        if (playlist == null) return NotFound();
        if (playlist.AuthorId != _userManager.GetUserId(User)) return Forbid();

        // Ids repetidos na lista valem só pela primeira vez (ToDictionary estourava com chave duplicada)
        var order = new Dictionary<Guid, int>();
        for (var index = 0; index < dto.MusicIds.Count; index++) order.TryAdd(dto.MusicIds[index], index);
        // Músicas não enviadas (ex.: ocultas) vão para o fim, mantendo a ordem relativa
        var i = 0;
        foreach (var t in playlist.Tracks.OrderBy(t => order.TryGetValue(t.MusicId, out var idx) ? idx : int.MaxValue).ThenBy(t => t.Position))
            t.Position = i++;

        playlist.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return await GetPlaylist(id);
    }

    /// <summary>Define o tom em que a música será tocada nesta playlist.</summary>
    [HttpPut("{id:guid}/musics/{musicId:guid}/key")]
    [Authorize]
    public async Task<IActionResult> SetTrackKey(Guid id, Guid musicId, SetTrackKeyDto dto)
    {
        var track = await _context.PlaylistTracks.Include(t => t.Playlist)
            .FirstOrDefaultAsync(t => t.PlaylistId == id && t.MusicId == musicId);
        if (track == null) return NotFound();
        if (track.Playlist!.AuthorId != _userManager.GetUserId(User)) return Forbid();
        if (!ContentRules.IsValidKey(dto.Key)) return BadRequest(ContentRules.InvalidKeyMessage);

        track.Key = string.IsNullOrWhiteSpace(dto.Key) ? null : dto.Key.Trim();
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{id:guid}/favorite")]
    [Authorize]
    [EnableRateLimiting("write")]
    public async Task<IActionResult> ToggleFavorite(Guid id)
    {
        var userId = _userManager.GetUserId(User);
        var user = await _context.Users.Include(u => u.FavoritePlaylists).FirstOrDefaultAsync(u => u.Id == userId);
        var playlist = await _context.Playlists.FindAsync(id);
        if (user == null || playlist == null) return NotFound();
        if (playlist.AuthorId != userId && (playlist.Visibility != "public" || playlist.IsHidden)) return NotFound();

        if (user.FavoritePlaylists.Any(p => p.Id == id)) user.FavoritePlaylists.Remove(playlist);
        else user.FavoritePlaylists.Add(playlist);

        try { await _context.SaveChangesAsync(); }
        catch (DbUpdateException ex) when (DbErrors.IsRaceConflict(ex))
        {
            // Clique duplo ou duas abas: outro pedido igual já fez a mudança. Devolve o estado de agora.
            _context.ChangeTracker.Clear();
        }

        var count = await _context.Users.CountAsync(u => u.FavoritePlaylists.Any(p => p.Id == id));
        await _context.Playlists.Where(p => p.Id == id).ExecuteUpdateAsync(s => s.SetProperty(p => p.Favorites, count));
        var isFavorited = await _context.Users.AnyAsync(u => u.Id == userId && u.FavoritePlaylists.Any(p => p.Id == id));
        return Ok(new { isFavorited, favoritesCount = count });
    }
}
