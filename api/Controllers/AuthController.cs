using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Linq;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly SignInManager<ApplicationUser> _signInManager;
    private readonly TokenService _tokenService;
    private readonly ApplicationDbContext _context;

    public AuthController(
        UserManager<ApplicationUser> userManager,
        SignInManager<ApplicationUser> signInManager,
        TokenService tokenService,
        ApplicationDbContext context)
    {
        _userManager = userManager;
        _signInManager = signInManager;
        _tokenService = tokenService;
        _context = context;
    }

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponseDto>> Register(RegisterDto dto)
    {
        if (await _userManager.Users.AnyAsync(u => u.UserName == dto.Username))
        {
            return BadRequest("Username already taken");
        }

        var user = new ApplicationUser
        {
            UserName = dto.Username,
            Email = dto.Email,
            Name = dto.Name
        };

        var result = await _userManager.CreateAsync(user, dto.Password);

        if (!result.Succeeded)
        {
            return BadRequest(result.Errors);
        }

        var token = _tokenService.GenerateToken(user);
        var refreshToken = _tokenService.GenerateRefreshToken();

        user.RefreshToken = refreshToken;
        user.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(7);
        await _userManager.UpdateAsync(user);

        return Ok(new AuthResponseDto
        {
            Token = token,
            RefreshToken = refreshToken,
            User = new UserDto
            {
                Id = user.Id,
                Name = user.Name,
                Username = user.UserName ?? user.Email!,
                Email = user.Email,
                Avatar = user.Avatar,
                Bio = user.Bio,
                Favorites = new List<string>(),
                Followers = 0,
                Following = 0
            }
        });
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponseDto>> Login(LoginDto dto)
    {
        var user = await _userManager.Users
            .Include(u => u.FavoriteMusics)
            .FirstOrDefaultAsync(u => u.Email == dto.Email);

        if (user == null)
        {
            return Unauthorized("Invalid credentials");
        }

        var result = await _signInManager.CheckPasswordSignInAsync(user, dto.Password, false);

        if (!result.Succeeded)
        {
            return Unauthorized("Invalid credentials");
        }

        var token = _tokenService.GenerateToken(user);
        var refreshToken = _tokenService.GenerateRefreshToken();

        user.RefreshToken = refreshToken;
        user.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(7);
        await _userManager.UpdateAsync(user);

        return Ok(new AuthResponseDto
        {
            Token = token,
            RefreshToken = refreshToken,
            User = new UserDto
            {
                Id = user.Id,
                Name = user.Name,
                Username = user.UserName ?? user.Email!,
                Email = user.Email,
                Avatar = user.Avatar,
                Bio = user.Bio,
                Favorites = user.FavoriteMusics.Select(c => c.Id.ToString()).ToList(),
                Followers = await _context.Entry(user).Collection(u => u.Followers).Query().CountAsync(),
                Following = await _context.Entry(user).Collection(u => u.Following).Query().CountAsync()
            }
        });
    }

    [HttpPost("google")]
    public async Task<ActionResult<AuthResponseDto>> GoogleLogin([FromBody] GoogleLoginDto dto)
    {
        try
        {
            var payload = await Google.Apis.Auth.GoogleJsonWebSignature.ValidateAsync(dto.Token);
            
            var user = await _userManager.FindByEmailAsync(payload.Email);

            if (user == null)
            {
                var baseUsername = GenerateBaseUsername(payload.Name, payload.Email);
                var uniqueUsername = await GenerateUniqueUsernameAsync(baseUsername);

                user = new ApplicationUser
                {
                    UserName = uniqueUsername,
                    Email = payload.Email,
                    Name = payload.Name,
                    Avatar = payload.Picture,
                    EmailConfirmed = true
                };

                var result = await _userManager.CreateAsync(user);
                if (!result.Succeeded)
                {
                    return BadRequest(result.Errors);
                }
            }
            else
            {
                // Update avatar if changed
                if (user.Avatar != payload.Picture)
                {
                    user.Avatar = payload.Picture;
                    await _userManager.UpdateAsync(user);
                }
            }

            var token = _tokenService.GenerateToken(user);
            var refreshToken = _tokenService.GenerateRefreshToken();

            user.RefreshToken = refreshToken;
            user.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(7);
            await _userManager.UpdateAsync(user);

            // Fetch favorites
            var userWithFavorites = await _userManager.Users
                .Include(u => u.FavoriteMusics)
                .FirstOrDefaultAsync(u => u.Id == user.Id);

            return Ok(new AuthResponseDto
            {
                Token = token,
                RefreshToken = refreshToken,
                User = new UserDto
                {
                    Id = user.Id,
                    Name = user.Name,
                    Username = user.UserName ?? user.Email!,
                    Email = user.Email!,
                    Avatar = user.Avatar,
                    Bio = user.Bio,
                    Favorites = userWithFavorites?.FavoriteMusics.Select(c => c.Id.ToString()).ToList() ?? new List<string>(),
                    Followers = await _context.Entry(user).Collection(u => u.Followers).Query().CountAsync(),
                    Following = await _context.Entry(user).Collection(u => u.Following).Query().CountAsync()
                }
            });
        }
        catch (Exception ex)
        {
            return BadRequest($"Invalid Google Token: {ex.Message}");
        }
    }

    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponseDto>> Refresh(RefreshTokenDto dto)
    {
        if (dto is null)
        {
            return BadRequest("Invalid client request");
        }

        var principal = _tokenService.GetPrincipalFromExpiredToken(dto.AccessToken);
        if (principal == null)
        {
            return BadRequest("Invalid access token or refresh token");
        }

        var username = principal.Identity?.Name;
        
        var userId = principal.FindFirstValue(System.Security.Claims.ClaimTypes.NameIdentifier);
        var user = await _userManager.FindByIdAsync(userId!);

        if (user == null || user.RefreshToken != dto.RefreshToken || user.RefreshTokenExpiryTime <= DateTime.UtcNow)
        {
            return BadRequest("Invalid access token or refresh token");
        }

        var newAccessToken = _tokenService.GenerateToken(user);
        var newRefreshToken = _tokenService.GenerateRefreshToken();

        user.RefreshToken = newRefreshToken;
        await _userManager.UpdateAsync(user);

        return Ok(new AuthResponseDto
        {
            Token = newAccessToken,
            RefreshToken = newRefreshToken,
            User = new UserDto
            {
                Id = user.Id,
                Name = user.Name,
                Username = user.UserName ?? user.Email!,
                Email = user.Email!,
                Avatar = user.Avatar,
                Bio = user.Bio,
                Favorites = _userManager.Users.Include(u => u.FavoriteMusics).Where(u => u.Id == user.Id).SelectMany(u => u.FavoriteMusics).Select(m => m.Id.ToString()).ToList(),
                Followers = await _context.Entry(user).Collection(u => u.Followers).Query().CountAsync(),
                Following = await _context.Entry(user).Collection(u => u.Following).Query().CountAsync()
            }
        });
    }

    [HttpGet("me")]
    [Microsoft.AspNetCore.Authorization.Authorize]
    public async Task<ActionResult<UserDto>> Me()
    {
        var userId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (userId == null) return Unauthorized();

        var user = await _userManager.Users
            .Include(u => u.FavoriteMusics)
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (user == null) return NotFound();

        return Ok(new UserDto
        {
            Id = user.Id,
            Name = user.Name,
            Username = user.UserName ?? user.Email!,
            Email = user.Email!,
            Avatar = user.Avatar,
            Bio = user.Bio,
            Favorites = user.FavoriteMusics.Select(c => c.Id.ToString()).ToList(),
            Followers = await _context.Entry(user).Collection(u => u.Followers).Query().CountAsync(),
            Following = await _context.Entry(user).Collection(u => u.Following).Query().CountAsync()
        });
    }

    private string GenerateBaseUsername(string name, string email)
    {
        if (!string.IsNullOrWhiteSpace(name))
        {
            // Remove accents and special characters, keep only letters and numbers
            var normalized = name.ToLower().Normalize(System.Text.NormalizationForm.FormD);
            var chars = normalized.Where(c => char.IsLetterOrDigit(c)).ToArray();
            var username = new string(chars);
            
            if (username.Length > 0) return username;
        }

        // Fallback to email prefix
        return email.Split('@')[0].ToLower().Replace(".", "").Replace("_", "");
    }

    private async Task<string> GenerateUniqueUsernameAsync(string baseUsername)
    {
        var username = baseUsername;
        var counter = 1;

        while (await _userManager.Users.AnyAsync(u => u.UserName == username))
        {
            // Append random number or increment
            username = $"{baseUsername}{counter}";
            counter++;
            
            // Safety break if too many iterations (unlikely)
            if (counter > 1000)
            {
                username = $"{baseUsername}{Guid.NewGuid().ToString().Substring(0, 4)}";
                break;
            }
        }

        return username;
    }
}
