using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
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

    public UsersController(UserManager<ApplicationUser> userManager, ApplicationDbContext context)
    {
        _userManager = userManager;
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<UserDto>>> GetUsers(
        [FromQuery] int limit = 10,
        [FromQuery] string sort = "followers")
    {
        var query = _userManager.Users
            .Include(u => u.Followers)
            .AsQueryable();

        if (sort == "followers")
        {
            query = query.OrderByDescending(u => u.Followers.Count);
        }

        var users = await query
            .Take(limit)
            .Select(u => new UserDto
            {
                Id = u.Id,
                Name = u.Name,
                Username = u.UserName!,
                Email = u.Email!,
                Avatar = u.Avatar,
                Followers = u.Followers.Count,
                Following = u.Following.Count
            })
            .ToListAsync();

        return Ok(users);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<UserDto>> GetUser(string id)
    {
        var user = await _userManager.Users
            .Include(u => u.FavoriteMusics)
            .Include(u => u.Followers)
            .FirstOrDefaultAsync(u => u.Id == id);

        if (user == null)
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
                isFollowing = currentUser.Following.Any(u => u.Id == id);
            }
        }

        return Ok(new UserDto
        {
            Id = user.Id,
            Name = user.Name,
            Username = user.UserName!,
            Email = user.Email!,
            Avatar = user.Avatar,
            Bio = user.Bio,
            Favorites = user.FavoriteMusics.Select(c => c.Id.ToString()).ToList(),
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

        if (dto.Username != user.UserName)
        {
            if (user.LastUsernameChangeDate.HasValue && user.LastUsernameChangeDate.Value.AddDays(1) > DateTime.UtcNow)
            {
                return BadRequest("You can only change your username once every 24 hours.");
            }

            if (await _userManager.Users.AnyAsync(u => u.UserName == dto.Username))
            {
                return BadRequest("Username already taken.");
            }

            user.UserName = dto.Username;
            user.LastUsernameChangeDate = DateTime.UtcNow;
        }

        user.Name = dto.Name;
        user.Bio = dto.Bio;
        user.Avatar = dto.Avatar;

        await _userManager.UpdateAsync(user);

        return Ok(new UserDto
        {
            Id = user.Id,
            Name = user.Name,
            Email = user.Email!,
            Avatar = user.Avatar,
            Favorites = await _context.Entry(user).Collection(u => u.FavoriteMusics).Query().Select(m => m.Id.ToString()).ToListAsync(),
            Followers = await _context.Entry(user).Collection(u => u.Followers).Query().CountAsync(),
            Following = await _context.Entry(user).Collection(u => u.Following).Query().CountAsync()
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

        var user = await _userManager.FindByIdAsync(id);
        if (user == null)
        {
            return NotFound();
        }

        var result = await _userManager.DeleteAsync(user);
        if (!result.Succeeded)
        {
            return BadRequest(result.Errors);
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

        await _context.SaveChangesAsync();

        return Ok(new { isFollowing = !isFollowing });
    }
    [HttpGet("{id}/following")]
    public async Task<ActionResult<IEnumerable<UserDto>>> GetFollowing(string id)
    {
        var user = await _userManager.Users
            .Include(u => u.Following)
            .ThenInclude(f => f.Followers) // Include followers of the followed users to count them
            .Include(u => u.Following)
            .ThenInclude(f => f.Following) // Include following of the followed users to count them
            .FirstOrDefaultAsync(u => u.Id == id);

        if (user == null) return NotFound();

        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var currentUser = currentUserId != null 
            ? await _userManager.Users.Include(u => u.Following).FirstOrDefaultAsync(u => u.Id == currentUserId)
            : null;

        var following = user.Following.Select(f => new UserDto
        {
            Id = f.Id,
            Name = f.Name,
            Username = f.UserName!,
            Email = f.Email!,
            Avatar = f.Avatar,
            Bio = f.Bio,
            Followers = f.Followers.Count,
            Following = f.Following.Count,
            IsFollowing = currentUser?.Following.Any(u => u.Id == f.Id) ?? false
        }).ToList();

        return Ok(following);
    }

    [HttpGet("{id}/followers")]
    public async Task<ActionResult<IEnumerable<UserDto>>> GetFollowers(string id)
    {
        var user = await _userManager.Users
            .Include(u => u.Followers)
            .ThenInclude(f => f.Followers)
            .Include(u => u.Followers)
            .ThenInclude(f => f.Following)
            .FirstOrDefaultAsync(u => u.Id == id);

        if (user == null) return NotFound();

        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var currentUser = currentUserId != null 
            ? await _userManager.Users.Include(u => u.Following).FirstOrDefaultAsync(u => u.Id == currentUserId)
            : null;

        var followers = user.Followers.Select(f => new UserDto
        {
            Id = f.Id,
            Name = f.Name,
            Username = f.UserName!,
            Email = f.Email!,
            Avatar = f.Avatar,
            Bio = f.Bio,
            Followers = f.Followers.Count,
            Following = f.Following.Count,
            IsFollowing = currentUser?.Following.Any(u => u.Id == f.Id) ?? false
        }).ToList();

        return Ok(followers);
    }
}
