using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class MusicsController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ModerationService _moderation;
    private readonly KeyedLocks _locks;

    public MusicsController(ApplicationDbContext context, UserManager<ApplicationUser> userManager, ModerationService moderation, KeyedLocks locks)
    {
        _context = context;
        _userManager = userManager;
        _moderation = moderation;
        _locks = locks;
    }

    private bool IsAdmin => User.IsInRole(Roles.Admin);

    [HttpGet]
    public async Task<ActionResult<IEnumerable<MusicDto>>> GetMusics(
        [FromQuery] string? search,
        [FromQuery] string? filter, // all, mine, favorites, library
        [FromQuery] string? category,
        [FromQuery] string? authorId,
        [FromQuery] string? sort, // recent, oldest, popular, favorites, az, za
        [FromQuery] int page = 1,
        [FromQuery] int limit = 10)
    {
        page = Paging.ClampPage(page);
        limit = Math.Clamp(limit, 1, 200);

        var query = _context.Musics.Include(c => c.Author).AsQueryable();

        // Sem diferenciar maiúsculas e acentos, e também pelo trecho da letra ("nao" acha "Não")
        var term = SearchIndex.Fold(search);
        if (term.Length > 0)
            query = query.Where(c => c.SearchText.Contains(term));

        var userId = _userManager.GetUserId(User);
        if (filter is "mine" or "favorites" or "library" && userId == null) return Unauthorized();

        query = filter switch
        {
            // Suas próprias cifras aparecem mesmo se ocultadas pela moderação
            "mine" => query.Where(c => c.AuthorId == userId),
            "favorites" => query.Where(c => c.FavoritedBy.Any(u => u.Id == userId) && !c.IsHidden && (c.Visibility == "public" || c.AuthorId == userId)),
            "library" => query.Where(c => c.AuthorId == userId || (c.FavoritedBy.Any(u => u.Id == userId) && c.Visibility == "public" && !c.IsHidden)),
            _ => query.Where(c => c.Visibility == "public" && !c.IsHidden),
        };

        // Cifras de um autor específico (perfil). Os filtros acima já garantem que
        // terceiros só vejam as públicas e não ocultas.
        if (!string.IsNullOrEmpty(authorId))
            query = query.Where(c => c.AuthorId == authorId);

        if (!string.IsNullOrEmpty(category) && category != "Todas")
            query = query.Where(c => c.Category == category);

        query = sort switch
        {
            "oldest" => query.OrderBy(c => c.CreatedAt),
            "popular" => query.OrderByDescending(c => c.Views),
            "favorites" => query.OrderByDescending(c => c.Favorites),
            // O site manda "a-z"; antes só "az" era aceito e o A-Z mostrava as mais recentes
            "az" or "a-z" => query.OrderBy(c => c.Title.ToLower()),
            "za" or "z-a" => query.OrderByDescending(c => c.Title.ToLower()),
            _ => query.OrderByDescending(c => c.CreatedAt)
        };

        var total = await query.CountAsync();
        var musics = await query.Skip((page - 1) * limit).Take(limit).ToListAsync();

        Response.Headers.Append("X-Total-Count", total.ToString());
        // Listagens não precisam do texto completo (deixa a resposta bem mais leve)
        return Ok(musics.Select(m => MusicDto.From(m, includeContent: false)));
    }

    /// <summary>
    /// Top cifras. period = trending ("Em alta": 7 dias → 30 dias → todos os tempos, sem repetir)
    /// ou all (total acumulado). Cache de 60s.
    /// </summary>
    [HttpGet("top")]
    public async Task<ActionResult<IEnumerable<MusicDto>>> GetTop(
        [FromServices] IMemoryCache cache,
        [FromQuery] string period = "trending",
        [FromQuery] string? category = null,
        [FromQuery] int limit = 100)
    {
        limit = Math.Clamp(limit, 1, 100);
        // Só valores conhecidos: evita encher o cache com categorias inventadas
        if (period is not ("trending" or "all")) period = "trending";
        if (category == "Todas") category = null;
        if (!string.IsNullOrWhiteSpace(category) && !MusicRanking.Categories.Contains(category)) return Ok(Array.Empty<MusicDto>());
        var key = $"top:{period}:{category}:{limit}";
        var list = await cache.GetOrCreateAsync(key, async e =>
        {
            e.AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(60);
            return period == "all"
                ? await MusicRanking.AllTimeAsync(_context, limit, category)
                : await MusicRanking.TrendingAsync(_context, limit, category);
        });
        return Ok(list);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<MusicDto>> GetMusic(Guid id)
    {
        var music = await _context.Musics.Include(c => c.Author).FirstOrDefaultAsync(c => c.Id == id);
        if (music == null) return NotFound();

        var userId = _userManager.GetUserId(User);
        var isOwner = userId != null && music.AuthorId == userId;

        if (music.IsHidden && !isOwner && !IsAdmin) return NotFound();
        if (music.Visibility == "private" && !isOwner && !IsAdmin) return Forbid();

        await _moderation.RegisterViewAsync(music, User, HttpContext);
        return MusicDto.From(music);
    }

    [HttpPost]
    [Authorize]
    [EnableRateLimiting("write")]
    public async Task<ActionResult<MusicDto>> CreateMusic(SaveMusicDto dto)
    {
        var user = await _userManager.GetUserAsync(User);
        if (user == null) return Unauthorized();
        if (ContentRules.NormalizeVisibility(dto.Visibility) == null) return BadRequest(ContentRules.InvalidVisibilityMessage);
        if (!ContentRules.IsValidReferenceUrl(dto.ReferenceUrl)) return BadRequest(ContentRules.InvalidReferenceUrlMessage);

        // Um pedido por vez por usuário: sem isso, vários pedidos juntos passam todos pela conferência do limite diário
        using var creationLock = await _locks.AcquireAsync("create:" + user.Id);

        var quota = await _moderation.CheckMusicQuotaAsync(user, IsAdmin);
        if (quota != null) return StatusCode(429, quota);

        var blocked = _moderation.FindBlockedWord(dto.Title, dto.Artist, dto.Content, string.Join(' ', dto.Tags ?? new()));
        if (blocked != null) return BadRequest("O conteúdo contém termos não permitidos pelas diretrizes da comunidade.");

        var music = new Music { AuthorId = user.Id, CreatedAt = DateTime.UtcNow };
        Apply(music, dto);
        _context.Musics.Add(music);
        _moderation.RecordCreation(user.Id, "music"); // conta para o limite diário mesmo se a cifra for apagada depois
        await _context.SaveChangesAsync();

        music.Author = user;
        return CreatedAtAction(nameof(GetMusic), new { id = music.Id }, MusicDto.From(music));
    }

    [HttpPut("{id:guid}")]
    [Authorize]
    [EnableRateLimiting("write")]
    public async Task<IActionResult> UpdateMusic(Guid id, SaveMusicDto dto)
    {
        var existing = await _context.Musics.FindAsync(id);
        if (existing == null) return NotFound();
        if (existing.AuthorId != _userManager.GetUserId(User)) return Forbid();
        if (ContentRules.NormalizeVisibility(dto.Visibility) == null) return BadRequest(ContentRules.InvalidVisibilityMessage);
        if (!ContentRules.IsValidReferenceUrl(dto.ReferenceUrl)) return BadRequest(ContentRules.InvalidReferenceUrlMessage);

        var blocked = _moderation.FindBlockedWord(dto.Title, dto.Artist, dto.Content, string.Join(' ', dto.Tags ?? new()));
        if (blocked != null) return BadRequest("O conteúdo contém termos não permitidos pelas diretrizes da comunidade.");

        Apply(existing, dto);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    private static void Apply(Music m, SaveMusicDto dto)
    {
        m.Title = dto.Title.Trim();
        m.Artist = dto.Artist.Trim();
        m.Content = ContentRules.CleanCifraContent(dto.Content);
        m.OriginalKey = dto.OriginalKey;
        m.Tuning = dto.Tuning;
        m.Category = dto.Category;
        m.Visibility = ContentRules.NormalizeVisibility(dto.Visibility) ?? "private"; // já validado; na dúvida, privado
        m.Tags = (dto.Tags ?? new()).Select(t => t.Trim()).Where(t => t.Length is > 0 and <= 40).Distinct().Take(15).ToList();
        m.Capo = dto.Capo;
        m.Bpm = dto.Bpm;
        m.ReferenceUrl = ContentRules.NormalizeReferenceUrl(dto.ReferenceUrl);
        m.UpdatedAt = DateTime.UtcNow;
    }

    [HttpDelete("{id:guid}")]
    [Authorize]
    public async Task<IActionResult> DeleteMusic(Guid id)
    {
        var music = await _context.Musics.FindAsync(id);
        if (music == null) return NotFound();
        if (music.AuthorId != _userManager.GetUserId(User)) return Forbid();

        _context.Musics.Remove(music);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{id:guid}/favorite")]
    [Authorize]
    [EnableRateLimiting("write")]
    public async Task<IActionResult> ToggleFavorite(Guid id)
    {
        var userId = _userManager.GetUserId(User);
        var user = await _context.Users.Include(u => u.FavoriteMusics).FirstOrDefaultAsync(u => u.Id == userId);
        var music = await _context.Musics.FindAsync(id);
        if (user == null || music == null) return NotFound();
        // Não dá para favoritar conteúdo privado/oculto de outra pessoa
        if (music.AuthorId != userId && (music.Visibility != "public" || music.IsHidden)) return NotFound();

        if (user.FavoriteMusics.Any(c => c.Id == id)) user.FavoriteMusics.Remove(music);
        else user.FavoriteMusics.Add(music);

        try { await _context.SaveChangesAsync(); }
        catch (DbUpdateException ex) when (DbErrors.IsRaceConflict(ex))
        {
            // Clique duplo ou duas abas: outro pedido igual já fez a mudança. Não é erro; devolve o estado de agora.
            _context.ChangeTracker.Clear();
        }

        // O contador vem da contagem real, não de "+1" em memória (que perde pedidos simultâneos)
        var count = await _context.Users.CountAsync(u => u.FavoriteMusics.Any(m => m.Id == id));
        await _context.Musics.Where(m => m.Id == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.Favorites, count));
        var isFavorited = await _context.Users.AnyAsync(u => u.Id == userId && u.FavoriteMusics.Any(m => m.Id == id));
        return Ok(new { isFavorited, favoritesCount = count });
    }
}
