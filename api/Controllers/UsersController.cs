using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/users")]
public class UsersController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ApplicationDbContext _context;
    private readonly ArranjoFacil.API.Services.ModerationService _moderation;

    public UsersController(UserManager<ApplicationUser> userManager, ApplicationDbContext context, ArranjoFacil.API.Services.ModerationService moderation)
    {
        _userManager = userManager;
        _context = context;
        _moderation = moderation;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<UserDto>>> GetUsers(
        [FromQuery] int limit = 10,
        [FromQuery] string sort = "followers")
    {
        // No máximo 50 por chamada, e banidos não aparecem
        limit = Math.Clamp(limit, 1, 50);
        var now = DateTimeOffset.UtcNow;
        var query = _userManager.Users
            .Where(u => !(u.BannedAt != null && u.LockoutEnd != null && u.LockoutEnd > now))
            .AsQueryable();

        query = sort == "recent"
            ? query.OrderByDescending(u => u.CreatedAt)
            : query.OrderByDescending(u => u.Followers.Count).ThenBy(u => u.CreatedAt);

        var users = await query
            .Take(limit)
            .Select(u => new UserDto
            {
                Id = u.Id,
                Name = u.Name,
                Username = u.UserName!,
                Avatar = u.Avatar,
                Followers = u.Followers.Count,
                Following = u.Following.Count
            })
            .ToListAsync();

        return Ok(users);
    }

    /// <summary>Busca por id ou pelo @username (sem diferenciar maiúsculas).</summary>
    [HttpGet("{id}")]
    public async Task<ActionResult<UserDto>> GetUser(string id)
    {
        var normalized = id.TrimStart('@').ToUpperInvariant();
        var user = await _userManager.Users
            .Include(u => u.FavoriteMusics)
            .Include(u => u.Followers)
            .FirstOrDefaultAsync(u => u.Id == id || u.NormalizedUserName == normalized);

        if (user == null)
        {
            return NotFound();
        }

        // Perfis banidos somem para o público. Um bloqueio temporário por tentativas de senha NÃO esconde o perfil:
        // senão quem chuta a senha de outra pessoa faria o perfil dela sumir.
        if (user.BannedAt != null && await _userManager.IsLockedOutAsync(user) && !User.IsInRole(Roles.Admin))
        {
            return NotFound();
        }

        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var isFollowing = false;

        if (currentUserId != null)
        {
            var currentUser = await _userManager.Users
                .Include(u => u.Following)
                .FirstOrDefaultAsync(u => u.Id == currentUserId);
            
            if (currentUser != null)
            {
                isFollowing = currentUser.Following.Any(u => u.Id == user.Id);
            }
        }

        return Ok(new UserDto
        {
            Id = user.Id,
            Name = user.Name,
            Username = user.UserName!,
            Email = currentUserId == user.Id ? user.Email! : string.Empty,
            Avatar = user.Avatar,
            Bio = user.Bio,
            // Só os favoritos que quem olha pode abrir: uma cifra que depois ficou privada ou oculta não aparece na lista dos outros
            Favorites = user.FavoriteMusics
                .Where(c => User.IsInRole(Roles.Admin) || c.AuthorId == currentUserId || (c.Visibility == "public" && !c.IsHidden))
                .Select(c => c.Id.ToString()).ToList(),
            Followers = user.Followers.Count,
            Following = await _context.Entry(user).Collection(u => u.Following).Query().CountAsync(),
            IsFollowing = isFollowing
        });
    }

    [HttpPut("{id}")]
    [Authorize]
    public async Task<ActionResult<UserDto>> UpdateUser(string id, UpdateUserDto dto)
    {
        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (currentUserId != id)
        {
            return Forbid();
        }

        var user = await _userManager.FindByIdAsync(id);
        if (user == null)
        {
            return NotFound();
        }

        if (string.IsNullOrWhiteSpace(dto.Name) || dto.Name.Length > 80)
        {
            return BadRequest("Informe um nome de até 80 caracteres.");
        }
        if (dto.Bio?.Length > 300)
        {
            return BadRequest("A bio pode ter no máximo 300 caracteres.");
        }

        // Username: vazio = não altera
        var newUsername = dto.Username?.Trim();
        if (!string.IsNullOrEmpty(newUsername) && !string.Equals(newUsername, user.UserName, StringComparison.Ordinal))
        {
            var onlyCaseChange = string.Equals(newUsername, user.UserName, StringComparison.OrdinalIgnoreCase);
            if (!onlyCaseChange && user.LastUsernameChangeDate.HasValue && user.LastUsernameChangeDate.Value.AddDays(1) > DateTime.UtcNow)
            {
                return BadRequest("Você só pode trocar o nome de usuário uma vez a cada 24 horas.");
            }

            if (newUsername.Length is < 3 or > 30)
            {
                return BadRequest("O nome de usuário deve ter entre 3 e 30 caracteres.");
            }

            var normalized = _userManager.NormalizeName(newUsername);
            if (await _userManager.Users.AnyAsync(u => u.NormalizedUserName == normalized && u.Id != user.Id))
            {
                return BadRequest("Este nome de usuário já está em uso.");
            }

            // SetUserNameAsync valida caracteres permitidos e nomes reservados
            var setName = await _userManager.SetUserNameAsync(user, newUsername);
            if (!setName.Succeeded)
            {
                return BadRequest(string.Join(" ", setName.Errors.Select(e => e.Description)));
            }
            if (!onlyCaseChange) user.LastUsernameChangeDate = DateTime.UtcNow;
        }

        if (_moderation.FindBlockedWord(dto.Name, dto.Bio, dto.Username) != null)
        {
            return BadRequest("O perfil contém termos não permitidos pelas diretrizes da comunidade.");
        }

        user.Name = dto.Name.Trim();
        user.Bio = dto.Bio;
        var oldAvatar = user.Avatar;
        // Avatar: null = não altera; "" = remove; senão só uma imagem que ESTE usuário enviou, ou a foto do Google
        if (dto.Avatar != null && dto.Avatar != user.Avatar)
        {
            if (dto.Avatar.Trim().Length == 0) user.Avatar = null;
            else if (dto.Avatar.StartsWith("https://lh3.googleusercontent.com/")
                     || await ImagesController.IsImageOwnedByAsync(_context, dto.Avatar, user.Id)) user.Avatar = dto.Avatar;
            else return BadRequest("Envie a foto pelo botão de upload.");
        }

        var update = await _userManager.UpdateAsync(user);
        if (!update.Succeeded)
        {
            return BadRequest(string.Join(" ", update.Errors.Select(e => e.Description)));
        }

        // Foto trocada ou removida: apaga a antiga do banco
        if (oldAvatar != user.Avatar) await ImagesController.DeleteIfUnusedAsync(_context, oldAvatar);

        return Ok(new UserDto
        {
            Id = user.Id,
            Name = user.Name,
            Username = user.UserName ?? string.Empty,
            Email = user.Email!,
            Avatar = user.Avatar,
            Bio = user.Bio,
            Favorites = await _context.Entry(user).Collection(u => u.FavoriteMusics).Query().Select(m => m.Id.ToString()).ToListAsync(),
            Followers = await _context.Entry(user).Collection(u => u.Followers).Query().CountAsync(),
            Following = await _context.Entry(user).Collection(u => u.Following).Query().CountAsync(),
            Role = await _userManager.IsInRoleAsync(user, Roles.Admin) ? "admin" : "user"
        });
    }

    [HttpDelete("{id}")]
    [Authorize]
    public async Task<ActionResult> DeleteUser(string id)
    {
        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (currentUserId != id)
        {
            return Forbid();
        }

        var user = await _context.Users
            .Include(u => u.Followers)
            .Include(u => u.Following)
            .Include(u => u.FavoriteMusics)
            .Include(u => u.FavoritePlaylists)
            .FirstOrDefaultAsync(u => u.Id == id);
        if (user == null)
        {
            return NotFound();
        }

        // Mantém os contadores coerentes nos itens que a pessoa favoritou e limpa vínculos
        foreach (var m in user.FavoriteMusics) m.Favorites = Math.Max(0, m.Favorites - 1);
        foreach (var p in user.FavoritePlaylists) p.Favorites = Math.Max(0, p.Favorites - 1);
        user.Followers.Clear();
        user.Following.Clear();
        user.FavoriteMusics.Clear();
        user.FavoritePlaylists.Clear();
        await _context.SaveChangesAsync();

        // Fotos enviadas pela pessoa saem junto (sessões e conteúdo são apagados em cascata)
        await _context.Images.Where(i => i.OwnerId == id).ExecuteDeleteAsync();

        var result = await _userManager.DeleteAsync(user);
        if (!result.Succeeded)
        {
            return BadRequest(string.Join(" ", result.Errors.Select(e => e.Description)));
        }

        return NoContent();
    }

    [HttpPost("{id}/follow")]
    [Authorize]
    public async Task<ActionResult> ToggleFollow(string id)
    {
        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (currentUserId == id)
        {
            return BadRequest("Cannot follow yourself");
        }

        var targetUser = await _userManager.FindByIdAsync(id);
        if (targetUser == null)
        {
            return NotFound();
        }

        var currentUser = await _userManager.Users
            .Include(u => u.Following)
            .FirstOrDefaultAsync(u => u.Id == currentUserId);

        if (currentUser == null) return Unauthorized();

        var isFollowing = currentUser.Following.Any(u => u.Id == id);

        if (isFollowing)
        {
            var userToUnfollow = currentUser.Following.First(u => u.Id == id);
            currentUser.Following.Remove(userToUnfollow);
        }
        else
        {
            currentUser.Following.Add(targetUser);
        }

        try { await _context.SaveChangesAsync(); }
        catch (DbUpdateException ex) when (DbErrors.IsRaceConflict(ex))
        {
            // Clique duplo ou duas abas: outro pedido igual já fez a mudança. Devolve o estado de agora.
            _context.ChangeTracker.Clear();
            var now = await _context.Users.AnyAsync(u => u.Id == currentUserId && u.Following.Any(f => f.Id == id));
            return Ok(new { isFollowing = now });
        }

        return Ok(new { isFollowing = !isFollowing });
    }
    [HttpGet("{id}/following")]
    public async Task<ActionResult<IEnumerable<UserDto>>> GetFollowing(
        string id,
        [FromQuery] int page = 1,
        [FromQuery] int limit = 10)
    {
        (page, limit) = (Paging.ClampPage(page), Math.Clamp(limit, 1, 100));
        var user = await _userManager.Users
            .Include(u => u.Following)
            .FirstOrDefaultAsync(u => u.Id == id);

        if (user == null) return NotFound();

        var total = user.Following.Count;
        var followingIds = user.Following.Select(f => f.Id).Skip((page - 1) * limit).Take(limit).ToList();

        var followingUsers = await _userManager.Users
            .Where(u => followingIds.Contains(u.Id))
            .Include(u => u.Followers)
            .Include(u => u.Following)
            .ToListAsync();

        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var currentUser = currentUserId != null 
            ? await _userManager.Users.Include(u => u.Following).FirstOrDefaultAsync(u => u.Id == currentUserId)
            : null;

        var followingDtos = followingUsers.Select(f => new UserDto
        {
            Id = f.Id,
            Name = f.Name,
            Username = f.UserName!,
            Avatar = f.Avatar,
            Bio = f.Bio,
            Followers = f.Followers.Count,
            Following = f.Following.Count,
            IsFollowing = currentUser?.Following.Any(u => u.Id == f.Id) ?? false
        }).ToList();

        Response.Headers.Append("X-Total-Count", total.ToString());

        return Ok(followingDtos);
    }

    [HttpGet("{id}/followers")]
    public async Task<ActionResult<IEnumerable<UserDto>>> GetFollowers(
        string id,
        [FromQuery] int page = 1,
        [FromQuery] int limit = 10)
    {
        (page, limit) = (Paging.ClampPage(page), Math.Clamp(limit, 1, 100));
        var user = await _userManager.Users
            .Include(u => u.Followers)
            .FirstOrDefaultAsync(u => u.Id == id);

        if (user == null) return NotFound();

        var total = user.Followers.Count;
        var followerIds = user.Followers.Select(f => f.Id).Skip((page - 1) * limit).Take(limit).ToList();

        var followerUsers = await _userManager.Users
            .Where(u => followerIds.Contains(u.Id))
            .Include(u => u.Followers)
            .Include(u => u.Following)
            .ToListAsync();

        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var currentUser = currentUserId != null 
            ? await _userManager.Users.Include(u => u.Following).FirstOrDefaultAsync(u => u.Id == currentUserId)
            : null;

        var followerDtos = followerUsers.Select(f => new UserDto
        {
            Id = f.Id,
            Name = f.Name,
            Username = f.UserName!,
            Avatar = f.Avatar,
            Bio = f.Bio,
            Followers = f.Followers.Count,
            Following = f.Following.Count,
            IsFollowing = currentUser?.Following.Any(u => u.Id == f.Id) ?? false
        }).ToList();

        Response.Headers.Append("X-Total-Count", total.ToString());

        return Ok(followerDtos);
    }
}
