using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

/// <summary>
/// Endpoints de administração. Todos exigem o papel "Admin".
/// </summary>
[ApiController]
[Route("api/admin")]
[Authorize(Roles = Roles.Admin)]
[RequireAdminInDb]
public partial class AdminController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ModerationService _moderation;
    private readonly IEmailService _email;
    private readonly SessionService _sessions;

    public AdminController(ApplicationDbContext context, UserManager<ApplicationUser> userManager, ModerationService moderation, IEmailService email, SessionService sessions)
    {
        _context = context;
        _userManager = userManager;
        _moderation = moderation;
        _email = email;
        _sessions = sessions;
    }

    private string? CurrentUserId => _userManager.GetUserId(User);

    private static (int page, int limit) Normalize(int page, int limit) =>
        (Paging.ClampPage(page), Math.Clamp(limit, 1, 100));

    // ───────────────────────── Dashboard ─────────────────────────

    [HttpGet("stats")]
    public async Task<ActionResult<AdminStatsDto>> GetStats()
    {
        var nowUtc = DateTimeOffset.UtcNow;
        var since = DateTime.UtcNow.AddDays(-30);
        var adminRoleId = await _context.Roles.Where(r => r.Name == Roles.Admin).Select(r => r.Id).FirstOrDefaultAsync();

        return new AdminStatsDto
        {
            TotalUsers = await _context.Users.CountAsync(),
            NewUsersLast30Days = await _context.Users.CountAsync(u => u.CreatedAt >= since),
            UnconfirmedUsers = await _context.Users.CountAsync(u => !u.EmailConfirmed),
            BlockedUsers = await _context.Users.CountAsync(u => u.BannedAt != null && u.LockoutEnd != null && u.LockoutEnd > nowUtc),
            Admins = adminRoleId == null ? 0 : await _context.UserRoles.CountAsync(ur => ur.RoleId == adminRoleId),
            TotalMusics = await _context.Musics.CountAsync(),
            PrivateMusics = await _context.Musics.CountAsync(m => m.Visibility == "private"),
            NewMusicsLast30Days = await _context.Musics.CountAsync(m => m.CreatedAt >= since),
            TotalViews = await _context.Musics.SumAsync(m => (long)m.Views),
            TotalPlaylists = await _context.Playlists.CountAsync(),
            MusicsByCategory = await _context.Musics
                .GroupBy(m => m.Category)
                .Select(g => new CategoryCountDto { Category = g.Key, Count = g.Count() })
                .OrderByDescending(c => c.Count)
                .ToListAsync(),
            RecentUsers = await _context.Users.OrderByDescending(u => u.CreatedAt).Take(5)
                .Select(u => new RecentItemDto { Id = u.Id, Title = u.Name, Subtitle = u.Email, CreatedAt = u.CreatedAt })
                .ToListAsync(),
            RecentMusics = await _context.Musics.OrderByDescending(m => m.CreatedAt).Take(5)
                .Select(m => new RecentItemDto { Id = m.Id.ToString(), Title = m.Title, Subtitle = m.Artist, CreatedAt = m.CreatedAt })
                .ToListAsync(),
            TopMusics = await _context.Musics.OrderByDescending(m => m.Views).Take(5)
                .Select(m => new RecentItemDto { Id = m.Id.ToString(), Title = m.Title, Subtitle = m.Views + " visualizações", CreatedAt = m.CreatedAt })
                .ToListAsync(),
        };
    }

    // ───────────────────────── Usuários ─────────────────────────

    [HttpGet("users")]
    public async Task<ActionResult<PagedResult<AdminUserDto>>> GetUsers(
        [FromQuery] string? search,
        [FromQuery] string? status, // all, admin, blocked, unconfirmed
        [FromQuery] string? sort,   // recent, oldest, az, musics
        [FromQuery] int page = 1,
        [FromQuery] int limit = 20)
    {
        var nowUtc = DateTimeOffset.UtcNow;
        (page, limit) = Normalize(page, limit);
        var adminRoleId = await _context.Roles.Where(r => r.Name == Roles.Admin).Select(r => r.Id).FirstOrDefaultAsync();
        var adminIds = _context.UserRoles.Where(ur => ur.RoleId == adminRoleId).Select(ur => ur.UserId);

        var query = _context.Users.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(u => u.Name.ToLower().Contains(s)
                                  || (u.UserName != null && u.UserName.ToLower().Contains(s))
                                  || (u.Email != null && u.Email.ToLower().Contains(s)));
        }

        query = status switch
        {
            "admin" => query.Where(u => adminIds.Contains(u.Id)),
            "blocked" => query.Where(u => u.BannedAt != null && u.LockoutEnd != null && u.LockoutEnd > nowUtc),
            "unconfirmed" => query.Where(u => !u.EmailConfirmed),
            _ => query
        };

        query = sort switch
        {
            "oldest" => query.OrderBy(u => u.CreatedAt),
            "az" => query.OrderBy(u => u.Name),
            "musics" => query.OrderByDescending(u => u.Musics.Count),
            _ => query.OrderByDescending(u => u.CreatedAt)
        };

        var total = await query.CountAsync();
        var items = await query.Skip((page - 1) * limit).Take(limit)
            .Select(u => new AdminUserDto
            {
                Id = u.Id,
                Name = u.Name,
                Username = u.UserName ?? "",
                Email = u.Email ?? "",
                Avatar = u.Avatar,
                Bio = u.Bio,
                EmailConfirmed = u.EmailConfirmed,
                IsAdmin = adminIds.Contains(u.Id),
                IsBlocked = u.BannedAt != null && u.LockoutEnd != null && u.LockoutEnd > nowUtc,
                LockoutEnd = u.LockoutEnd,
                HasPassword = u.PasswordHash != null,
                BanReason = u.BanReason,
                Warnings = u.Warnings,
                LastSeenAt = u.LastSeenAt,
                LastLoginAt = u.LastLoginAt,
                CreatedAt = u.CreatedAt,
                MusicsCount = u.Musics.Count,
                PlaylistsCount = u.Playlists.Count,
                FollowersCount = u.Followers.Count,
                FollowingCount = u.Following.Count,
            })
            .ToListAsync();

        return new PagedResult<AdminUserDto> { Items = items, Total = total, Page = page, Limit = limit };
    }

    [HttpGet("users/{id}")]
    public async Task<ActionResult<AdminUserDto>> GetUser(string id)
    {
        var result = await GetUsersById(id);
        return result == null ? NotFound() : result;
    }

    private async Task<AdminUserDto?> GetUsersById(string id)
    {
        var nowUtc = DateTimeOffset.UtcNow;
        var user = await _context.Users
            .Where(u => u.Id == id)
            .Select(u => new AdminUserDto
            {
                Id = u.Id,
                Name = u.Name,
                Username = u.UserName ?? "",
                Email = u.Email ?? "",
                Avatar = u.Avatar,
                Bio = u.Bio,
                EmailConfirmed = u.EmailConfirmed,
                IsBlocked = u.BannedAt != null && u.LockoutEnd != null && u.LockoutEnd > nowUtc,
                LockoutEnd = u.LockoutEnd,
                HasPassword = u.PasswordHash != null,
                BanReason = u.BanReason,
                Warnings = u.Warnings,
                LastSeenAt = u.LastSeenAt,
                LastLoginAt = u.LastLoginAt,
                CreatedAt = u.CreatedAt,
                MusicsCount = u.Musics.Count,
                PlaylistsCount = u.Playlists.Count,
                FollowersCount = u.Followers.Count,
                FollowingCount = u.Following.Count,
            })
            .FirstOrDefaultAsync();

        if (user == null) return null;
        var entity = await _userManager.FindByIdAsync(id);
        user.IsAdmin = await _userManager.IsInRoleAsync(entity!, Roles.Admin);
        return user;
    }

    [HttpPut("users/{id}")]
    public async Task<ActionResult<AdminUserDto>> UpdateUser(string id, AdminUpdateUserDto dto)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound();

        if (string.IsNullOrWhiteSpace(dto.Name) || string.IsNullOrWhiteSpace(dto.Username) || string.IsNullOrWhiteSpace(dto.Email))
            return BadRequest("Nome, username e email são obrigatórios.");

        if (dto.Username != user.UserName &&
            await _userManager.Users.AnyAsync(u => u.UserName == dto.Username && u.Id != id))
            return BadRequest("Username já está em uso.");

        if (!string.Equals(dto.Email, user.Email, StringComparison.OrdinalIgnoreCase) &&
            await _userManager.Users.AnyAsync(u => u.Email == dto.Email && u.Id != id))
            return BadRequest("Email já está em uso.");

        user.Name = dto.Name.Trim();
        user.Bio = dto.Bio;
        // Admin pode remover a foto (moderação) ou manter/usar imagem do próprio site; nunca link externo
        if (string.IsNullOrWhiteSpace(dto.Avatar)) user.Avatar = null;
        else if (dto.Avatar != user.Avatar)
        {
            if (!ImagesController.IsOwnImageUrl(dto.Avatar) && !dto.Avatar.StartsWith("https://lh3.googleusercontent.com/"))
                return BadRequest("Use uma imagem enviada pelo site.");
            user.Avatar = dto.Avatar;
        }
        user.EmailConfirmed = dto.EmailConfirmed;

        if (dto.Username != user.UserName)
        {
            var r = await _userManager.SetUserNameAsync(user, dto.Username.Trim());
            if (!r.Succeeded) return BadRequest(string.Join(" ", r.Errors.Select(e => e.Description)));
        }
        if (!string.Equals(dto.Email, user.Email, StringComparison.Ordinal))
        {
            // SetEmailAsync desmarca a confirmação; reaplicamos o valor escolhido no painel
            var r = await _userManager.SetEmailAsync(user, dto.Email.Trim());
            if (!r.Succeeded) return BadRequest(string.Join(" ", r.Errors.Select(e => e.Description)));
            user.EmailConfirmed = dto.EmailConfirmed;
        }

        var update = await _userManager.UpdateAsync(user);
        if (!update.Succeeded) return BadRequest(string.Join(" ", update.Errors.Select(e => e.Description)));

        return (await GetUsersById(id))!;
    }

    [HttpPost("users/{id}/role")]
    public async Task<IActionResult> SetAdmin(string id, [FromBody] SetAdminDto dto)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound();
        if (id == CurrentUserId && !dto.IsAdmin)
            return BadRequest("Você não pode remover seu próprio acesso de admin.");

        var isAdmin = await _userManager.IsInRoleAsync(user, Roles.Admin);
        IdentityResult result = IdentityResult.Success;
        if (dto.IsAdmin && !isAdmin) result = await _userManager.AddToRoleAsync(user, Roles.Admin);
        if (!dto.IsAdmin && isAdmin) result = await _userManager.RemoveFromRoleAsync(user, Roles.Admin);
        _moderation.Log(User, "role", "user", id, user.Name, dto.IsAdmin ? "tornou admin" : "removeu admin");
        await _context.SaveChangesAsync();

        if (!result.Succeeded) return BadRequest(string.Join(" ", result.Errors.Select(e => e.Description)));
        // Força novo login para o papel refletir no token
        await _sessions.RevokeAllAsync(user.Id, "role-change");
        await _userManager.UpdateAsync(user);
        return NoContent();
    }

    [HttpPost("users/{id}/block")]
    public async Task<IActionResult> BlockUser(string id, [FromBody] BlockUserDto dto)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound();
        if (id == CurrentUserId) return BadRequest("Você não pode bloquear a si mesmo.");
        if (dto.Blocked && await _userManager.IsInRoleAsync(user, Roles.Admin))
            return BadRequest("Remova o papel de admin antes de banir este usuário.");

        await _userManager.SetLockoutEnabledAsync(user, true);
        var until = dto.Blocked
            ? (dto.Days is > 0 ? DateTimeOffset.UtcNow.AddDays(dto.Days.Value) : DateTimeOffset.UtcNow.AddYears(100))
            : (DateTimeOffset?)null;
        await _userManager.SetLockoutEndDateAsync(user, until);

        if (dto.Blocked)
        {
            user.BannedAt = DateTime.UtcNow;
            user.BanReason = dto.Reason?.Trim();
            // Invalida sessão: o refresh token deixa de funcionar
            await _sessions.RevokeAllAsync(user.Id, "banned");

            // Opcional: oculta todo o conteúdo público do usuário (útil para spam/bots)
            if (dto.HideContent)
            {
                await _context.Musics.Where(m => m.AuthorId == id && !m.IsHidden)
                    .ExecuteUpdateAsync(s => s.SetProperty(m => m.IsHidden, true).SetProperty(m => m.HiddenReason, "Autor banido"));
                await _context.Playlists.Where(p => p.AuthorId == id && !p.IsHidden)
                    .ExecuteUpdateAsync(s => s.SetProperty(p => p.IsHidden, true).SetProperty(p => p.HiddenReason, "Autor banido"));
            }
        }
        else
        {
            user.BannedAt = null;
            user.BanReason = null;
            await _userManager.ResetAccessFailedCountAsync(user);
        }
        await _userManager.UpdateAsync(user);

        _moderation.Log(User, dto.Blocked ? "ban" : "unban", "user", id, user.Name,
            dto.Blocked ? $"{(dto.Days is > 0 ? dto.Days + " dia(s)" : "permanente")}{(string.IsNullOrWhiteSpace(dto.Reason) ? "" : " — " + dto.Reason)}" : null);
        await _context.SaveChangesAsync();

        if (dto.Blocked && dto.NotifyByEmail && user.Email != null)
        {
            var periodo = dto.Days is > 0 ? $"por {dto.Days} dia(s)" : "por tempo indeterminado";
            await TrySendEmail(user, "Sua conta foi suspensa - Arranjo Fácil",
                $"<p>Olá, {System.Net.WebUtility.HtmlEncode(user.Name)}.</p><p>Sua conta foi suspensa {periodo} por violar as Diretrizes da Comunidade.</p>" +
                (string.IsNullOrWhiteSpace(dto.Reason) ? "" : $"<p><b>Motivo:</b> {System.Net.WebUtility.HtmlEncode(dto.Reason)}</p>") +
                "<p>Se acredita que foi um engano, responda este email.</p>");
        }
        return NoContent();
    }

    /// <summary>Advertência formal: incrementa o contador e (opcionalmente) avisa por email.</summary>
    [HttpPost("users/{id}/warn")]
    public async Task<IActionResult> WarnUser(string id, [FromBody] WarnUserDto dto)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound();
        if (string.IsNullOrWhiteSpace(dto.Reason)) return BadRequest("Informe o motivo.");

        user.Warnings++;
        await _userManager.UpdateAsync(user);
        _moderation.Log(User, "warn", "user", id, user.Name, dto.Reason);
        await _context.SaveChangesAsync();

        if (dto.NotifyByEmail && user.Email != null)
        {
            await TrySendEmail(user, "Aviso da moderação - Arranjo Fácil",
                $"<p>Olá, {System.Net.WebUtility.HtmlEncode(user.Name)}.</p><p>Recebemos registros de que sua conta violou as Diretrizes da Comunidade:</p>" +
                $"<p><b>{System.Net.WebUtility.HtmlEncode(dto.Reason)}</b></p><p>Este é o aviso nº {user.Warnings}. Reincidências podem levar à suspensão da conta.</p>");
        }
        return Ok(new { warnings = user.Warnings });
    }

    private async Task TrySendEmail(ApplicationUser user, string subject, string html)
    {
        try { await _email.SendEmailAsync(user.Name, user.Email!, subject, html); }
        catch { /* falha no email não deve impedir a ação de moderação */ }
    }

    [HttpPost("users/{id}/password")]
    public async Task<IActionResult> SetPassword(string id, [FromBody] AdminSetPasswordDto dto)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound();

        if (await _userManager.HasPasswordAsync(user))
        {
            var removed = await _userManager.RemovePasswordAsync(user);
            if (!removed.Succeeded) return BadRequest(string.Join(" ", removed.Errors.Select(e => e.Description)));
        }
        var result = await _userManager.AddPasswordAsync(user, dto.NewPassword);
        _moderation.Log(User, "password", "user", id, user.Name, null);
        if (!result.Succeeded) return BadRequest(string.Join(" ", result.Errors.Select(e => e.Description)));

        await _sessions.RevokeAllAsync(user.Id, "admin-password");
        await _userManager.UpdateAsync(user);
        return NoContent();
    }

    [HttpDelete("users/{id}")]
    public async Task<IActionResult> DeleteUser(string id)
    {
        if (id == CurrentUserId) return BadRequest("Você não pode apagar sua própria conta pelo painel.");
        var user = await _context.Users
            .Include(u => u.Followers)
            .Include(u => u.Following)
            .Include(u => u.FavoriteMusics)
            .Include(u => u.FavoritePlaylists)
            .FirstOrDefaultAsync(u => u.Id == id);
        if (user == null) return NotFound();

        // Mantém contadores coerentes nos itens que ele favoritou
        foreach (var m in user.FavoriteMusics) m.Favorites = Math.Max(0, m.Favorites - 1);
        foreach (var p in user.FavoritePlaylists) p.Favorites = Math.Max(0, p.Favorites - 1);
        user.Followers.Clear();
        user.Following.Clear();
        user.FavoriteMusics.Clear();
        user.FavoritePlaylists.Clear();
        await _context.SaveChangesAsync();

        // As fotos da pessoa saem junto (a exclusão feita pela própria pessoa já fazia isso)
        await _context.Images.Where(i => i.OwnerId == id).ExecuteDeleteAsync();

        _moderation.Log(User, "delete", "user", id, user.Name, null);
        var result = await _userManager.DeleteAsync(user);
        if (!result.Succeeded) return BadRequest(string.Join(" ", result.Errors.Select(e => e.Description)));
        return NoContent();
    }

    // ───────────────────────── Cifras ─────────────────────────

    [HttpGet("musics")]
    public async Task<ActionResult<PagedResult<AdminMusicDto>>> GetMusics(
        [FromQuery] string? search,
        [FromQuery] string? category,
        [FromQuery] string? visibility,
        [FromQuery] string? authorId,
        [FromQuery] string? sort, // recent, oldest, updated, views, favorites, az
        [FromQuery] int page = 1,
        [FromQuery] int limit = 20)
    {
        (page, limit) = Normalize(page, limit);
        var query = _context.Musics.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(m => m.Title.ToLower().Contains(s) || m.Artist.ToLower().Contains(s)
                                  || (m.Author != null && m.Author.Name.ToLower().Contains(s)));
        }
        if (!string.IsNullOrWhiteSpace(category)) query = query.Where(m => m.Category == category);
        if (visibility == "hidden") query = query.Where(m => m.IsHidden);
        else if (!string.IsNullOrWhiteSpace(visibility)) query = query.Where(m => m.Visibility == visibility);
        if (!string.IsNullOrWhiteSpace(authorId)) query = query.Where(m => m.AuthorId == authorId);

        query = sort switch
        {
            "oldest" => query.OrderBy(m => m.CreatedAt),
            "updated" => query.OrderByDescending(m => m.UpdatedAt),
            "views" => query.OrderByDescending(m => m.Views),
            "favorites" => query.OrderByDescending(m => m.Favorites),
            "az" => query.OrderBy(m => m.Title),
            _ => query.OrderByDescending(m => m.CreatedAt)
        };

        var total = await query.CountAsync();
        var items = await query.Skip((page - 1) * limit).Take(limit)
            .Select(m => new AdminMusicDto
            {
                Id = m.Id,
                Title = m.Title,
                Artist = m.Artist,
                OriginalKey = m.OriginalKey,
                Tuning = m.Tuning,
                Category = m.Category,
                Visibility = m.Visibility,
                IsHidden = m.IsHidden,
                HiddenReason = m.HiddenReason,
                Tags = m.Tags,
                Views = m.Views,
                Favorites = m.Favorites,
                PlaylistsCount = m.Playlists.Count,
                CreatedAt = m.CreatedAt,
                UpdatedAt = m.UpdatedAt,
                AuthorId = m.AuthorId,
                AuthorName = m.Author != null ? m.Author.Name : "",
                AuthorUsername = m.Author != null ? m.Author.UserName : null,
            })
            .ToListAsync();

        return new PagedResult<AdminMusicDto> { Items = items, Total = total, Page = page, Limit = limit };
    }

    [HttpGet("musics/{id:guid}")]
    public async Task<ActionResult<AdminMusicDto>> GetMusic(Guid id)
    {
        var m = await _context.Musics.Include(x => x.Author).FirstOrDefaultAsync(x => x.Id == id);
        if (m == null) return NotFound();
        return ToDto(m, includeContent: true);
    }

    [HttpPost("musics")]
    public async Task<ActionResult<AdminMusicDto>> CreateMusic(AdminSaveMusicDto dto)
    {
        if (ContentRules.NormalizeVisibility(dto.Visibility) == null) return BadRequest(ContentRules.InvalidVisibilityMessage);
        if (!ContentRules.IsValidReferenceUrl(dto.ReferenceUrl)) return BadRequest(ContentRules.InvalidReferenceUrlMessage);
        var authorId =string.IsNullOrWhiteSpace(dto.AuthorId) ? CurrentUserId! : dto.AuthorId;
        if (!await _context.Users.AnyAsync(u => u.Id == authorId)) return BadRequest("Autor não encontrado.");

        var music = new Music { AuthorId = authorId, CreatedAt = DateTime.UtcNow };
        Apply(music, dto);
        _context.Musics.Add(music);
        await _context.SaveChangesAsync();
        await _context.Entry(music).Reference(m => m.Author).LoadAsync();
        return ToDto(music, includeContent: true);
    }

    [HttpPut("musics/{id:guid}")]
    public async Task<ActionResult<AdminMusicDto>> UpdateMusic(Guid id, AdminSaveMusicDto dto)
    {
        var music = await _context.Musics.Include(m => m.Author).FirstOrDefaultAsync(m => m.Id == id);
        if (music == null) return NotFound();
        if (ContentRules.NormalizeVisibility(dto.Visibility) == null) return BadRequest(ContentRules.InvalidVisibilityMessage);
        if (!ContentRules.IsValidReferenceUrl(dto.ReferenceUrl)) return BadRequest(ContentRules.InvalidReferenceUrlMessage);

        if (!string.IsNullOrWhiteSpace(dto.AuthorId) && dto.AuthorId != music.AuthorId)
        {
            if (!await _context.Users.AnyAsync(u => u.Id == dto.AuthorId)) return BadRequest("Autor não encontrado.");
            music.AuthorId = dto.AuthorId;
        }
        Apply(music, dto);
        await _context.SaveChangesAsync();
        await _context.Entry(music).Reference(m => m.Author).LoadAsync();
        return ToDto(music, includeContent: true);
    }

    [HttpDelete("musics/{id:guid}")]
    public async Task<IActionResult> DeleteMusic(Guid id)
    {
        var music = await _context.Musics.FindAsync(id);
        if (music == null) return NotFound();
        _context.Musics.Remove(music);
        _moderation.Log(User, "delete", "music", id.ToString(), music.Title, null);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("musics/bulk")]
    public async Task<IActionResult> BulkMusics(BulkActionDto dto)
    {
        if (dto.Ids.Count == 0) return BadRequest("Nenhum item selecionado.");
        var musics = await _context.Musics.Where(m => dto.Ids.Contains(m.Id)).ToListAsync();

        switch (dto.Action)
        {
            case "delete":
                _context.Musics.RemoveRange(musics);
                foreach (var m in musics) _moderation.Log(User, "delete", "music", m.Id.ToString(), m.Title, "ação em massa");
                break;
            case "public":
            case "private":
                foreach (var m in musics) { m.Visibility = dto.Action; m.UpdatedAt = DateTime.UtcNow; }
                break;
            case "category":
                if (string.IsNullOrWhiteSpace(dto.Value)) return BadRequest("Categoria obrigatória.");
                foreach (var m in musics) { m.Category = dto.Value; m.UpdatedAt = DateTime.UtcNow; }
                break;
            default:
                return BadRequest("Ação inválida.");
        }
        await _context.SaveChangesAsync();
        return Ok(new { affected = musics.Count });
    }

    private static void Apply(Music music, AdminSaveMusicDto dto)
    {
        music.Title = dto.Title.Trim();
        music.Artist = dto.Artist.Trim();
        music.Content = ContentRules.CleanCifraContent(dto.Content);
        music.OriginalKey = dto.OriginalKey;
        music.Tuning = dto.Tuning;
        music.Category = dto.Category;
        music.Visibility = ContentRules.NormalizeVisibility(dto.Visibility) ?? "private";
        music.Tags = dto.Tags ?? new();
        music.Capo = dto.Capo;
        music.Bpm = dto.Bpm;
        music.ReferenceUrl = ContentRules.NormalizeReferenceUrl(dto.ReferenceUrl);
        music.UpdatedAt = DateTime.UtcNow;
    }

    private static AdminMusicDto ToDto(Music m, bool includeContent) => new()
    {
        Id = m.Id,
        Title = m.Title,
        Artist = m.Artist,
        Content = includeContent ? m.Content : null,
        OriginalKey = m.OriginalKey,
        Tuning = m.Tuning,
        Category = m.Category,
        Visibility = m.Visibility,
        IsHidden = m.IsHidden,
        HiddenReason = m.HiddenReason,
        Tags = m.Tags,
        Capo = m.Capo,
        Bpm = m.Bpm,
        ReferenceUrl = m.ReferenceUrl,
        Views = m.Views,
        Favorites = m.Favorites,
        CreatedAt = m.CreatedAt,
        UpdatedAt = m.UpdatedAt,
        AuthorId = m.AuthorId,
        AuthorName = m.Author?.Name ?? "",
        AuthorUsername = m.Author?.UserName,
    };

    // ───────────────────────── Playlists ─────────────────────────

    [HttpGet("playlists")]
    public async Task<ActionResult<PagedResult<AdminPlaylistDto>>> GetPlaylists(
        [FromQuery] string? search,
        [FromQuery] string? visibility,
        [FromQuery] string? authorId,
        [FromQuery] string? sort,
        [FromQuery] int page = 1,
        [FromQuery] int limit = 20)
    {
        (page, limit) = Normalize(page, limit);
        var query = _context.Playlists.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(p => p.Title.ToLower().Contains(s) || (p.Author != null && p.Author.Name.ToLower().Contains(s)));
        }
        if (visibility == "hidden") query = query.Where(p => p.IsHidden);
        else if (!string.IsNullOrWhiteSpace(visibility)) query = query.Where(p => p.Visibility == visibility);
        if (!string.IsNullOrWhiteSpace(authorId)) query = query.Where(p => p.AuthorId == authorId);

        query = sort switch
        {
            "oldest" => query.OrderBy(p => p.CreatedAt),
            "az" => query.OrderBy(p => p.Title),
            "size" => query.OrderByDescending(p => p.Musics.Count),
            "favorites" => query.OrderByDescending(p => p.Favorites),
            _ => query.OrderByDescending(p => p.CreatedAt)
        };

        var total = await query.CountAsync();
        var items = await query.Skip((page - 1) * limit).Take(limit)
            .Select(p => new AdminPlaylistDto
            {
                Id = p.Id,
                Title = p.Title,
                Description = p.Description,
                Visibility = p.Visibility,
                IsHidden = p.IsHidden,
                HiddenReason = p.HiddenReason,
                Favorites = p.Favorites,
                MusicsCount = p.Musics.Count,
                CreatedAt = p.CreatedAt,
                UpdatedAt = p.UpdatedAt,
                AuthorId = p.AuthorId,
                AuthorName = p.Author != null ? p.Author.Name : "",
            })
            .ToListAsync();

        return new PagedResult<AdminPlaylistDto> { Items = items, Total = total, Page = page, Limit = limit };
    }

    [HttpGet("playlists/{id:guid}")]
    public async Task<ActionResult<AdminPlaylistDto>> GetPlaylist(Guid id)
    {
        var p = await _context.Playlists
            .Include(x => x.Author)
            .Include(x => x.Musics)
            .FirstOrDefaultAsync(x => x.Id == id);
        if (p == null) return NotFound();

        return new AdminPlaylistDto
        {
            Id = p.Id,
            Title = p.Title,
            Description = p.Description,
            Visibility = p.Visibility,
            IsHidden = p.IsHidden,
            HiddenReason = p.HiddenReason,
            Favorites = p.Favorites,
            MusicsCount = p.Musics.Count,
            CreatedAt = p.CreatedAt,
            UpdatedAt = p.UpdatedAt,
            AuthorId = p.AuthorId,
            AuthorName = p.Author?.Name ?? "",
            Musics = p.Musics.OrderBy(m => m.Title)
                .Select(m => new PlaylistMusicItemDto { Id = m.Id, Title = m.Title, Artist = m.Artist, OriginalKey = m.OriginalKey })
                .ToList(),
        };
    }

    [HttpPut("playlists/{id:guid}")]
    public async Task<IActionResult> UpdatePlaylist(Guid id, AdminSavePlaylistDto dto)
    {
        var p = await _context.Playlists.FindAsync(id);
        if (p == null) return NotFound();
        if (string.IsNullOrWhiteSpace(dto.Title)) return BadRequest("Título obrigatório.");
        var playlistVisibility = ContentRules.NormalizeVisibility(dto.Visibility);
        if (playlistVisibility == null) return BadRequest(ContentRules.InvalidVisibilityMessage);

        p.Title = dto.Title.Trim();
        p.Description = dto.Description;
        if (dto.RemoveCover && p.Cover != null)
        {
            p.Cover = null;
            _moderation.Log(User, "edit", "playlist", id.ToString(), p.Title, "capa removida");
        }
        p.Visibility = playlistVisibility;
        if (!string.IsNullOrWhiteSpace(dto.AuthorId) && dto.AuthorId != p.AuthorId)
        {
            if (!await _context.Users.AnyAsync(u => u.Id == dto.AuthorId)) return BadRequest("Autor não encontrado.");
            p.AuthorId = dto.AuthorId;
        }
        p.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("playlists/{id:guid}/musics/{musicId:guid}")]
    public async Task<IActionResult> RemovePlaylistMusic(Guid id, Guid musicId)
    {
        var p = await _context.Playlists.Include(x => x.Musics).FirstOrDefaultAsync(x => x.Id == id);
        if (p == null) return NotFound();
        var m = p.Musics.FirstOrDefault(x => x.Id == musicId);
        if (m != null)
        {
            p.Musics.Remove(m);
            p.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
        }
        return NoContent();
    }

    [HttpDelete("playlists/{id:guid}")]
    public async Task<IActionResult> DeletePlaylist(Guid id)
    {
        var p = await _context.Playlists.FindAsync(id);
        if (p == null) return NotFound();
        _context.Playlists.Remove(p);
        _moderation.Log(User, "delete", "playlist", id.ToString(), p.Title, null);
        await _context.SaveChangesAsync();
        return NoContent();
    }
}
