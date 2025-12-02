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
    private readonly IEmailService _emailService;

    public AuthController(
        UserManager<ApplicationUser> userManager,
        SignInManager<ApplicationUser> signInManager,
        TokenService tokenService,
        ApplicationDbContext context,
        IEmailService emailService)
    {
        _userManager = userManager;
        _signInManager = signInManager;
        _tokenService = tokenService;
        _context = context;
        _emailService = emailService;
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

        // Generate email confirmation token
        var token = await _userManager.GenerateEmailConfirmationTokenAsync(user);
        var confirmationLink = $"http://localhost:5173/confirm-email?userId={user.Id}&token={System.Net.WebUtility.UrlEncode(token)}";

        await _emailService.SendEmailAsync(
            user.Name,
            user.Email!,
            "Confirme seu email - Arranjo Fácil",
            $"<h1>Bem-vindo ao Arranjo Fácil!</h1><p>Por favor, confirme seu email clicando <a href='{confirmationLink}'>aqui</a>.</p>");

        return Ok(new { message = "Registration successful. Please check your email to confirm your account." });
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

        if (!await _userManager.IsEmailConfirmedAsync(user))
        {
            return Unauthorized("Email not confirmed. Please check your inbox.");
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
                Email = user.Email!,
                Avatar = user.Avatar,
                Bio = user.Bio,
                Favorites = user.FavoriteMusics.Select(c => c.Id.ToString()).ToList(),
                Followers = await _context.Entry(user).Collection(u => u.Followers).Query().CountAsync(),
                Following = await _context.Entry(user).Collection(u => u.Following).Query().CountAsync()
            }
        });
    }

    [HttpPost("confirm-email")]
    public async Task<IActionResult> ConfirmEmail([FromBody] ConfirmEmailDto dto)
    {
        var user = await _userManager.FindByIdAsync(dto.UserId);
        if (user == null)
            return BadRequest("Invalid user ID");

        var result = await _userManager.ConfirmEmailAsync(user, dto.Token);
        if (result.Succeeded)
        {
            return Ok(new { message = "Email confirmed successfully" });
        }

        return BadRequest("Error confirming email");
    }

    [HttpPost("resend-confirmation-email")]
    public async Task<IActionResult> ResendConfirmationEmail([FromBody] ResendConfirmationEmailDto dto)
    {
        var user = await _userManager.FindByEmailAsync(dto.Email);
        if (user == null)
        {
            return Ok(new { message = "If your email is registered and not confirmed, you will receive a new confirmation link." });
        }

        if (await _userManager.IsEmailConfirmedAsync(user))
        {
            return BadRequest("Email is already confirmed.");
        }

        var token = await _userManager.GenerateEmailConfirmationTokenAsync(user);
        var confirmationLink = $"http://localhost:5173/confirm-email?userId={user.Id}&token={System.Net.WebUtility.UrlEncode(token)}";

        await _emailService.SendEmailAsync(
            user.Name,
            user.Email!,
            "Confirme seu email - Arranjo Fácil",
            $"<h1>Bem-vindo ao Arranjo Fácil!</h1><p>Por favor, confirme seu email clicando <a href='{confirmationLink}'>aqui</a>.</p>");

        return Ok(new { message = "Confirmation email sent." });
    }

    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordDto dto)
    {
        var user = await _userManager.FindByEmailAsync(dto.Email);
        if (user == null || !(await _userManager.IsEmailConfirmedAsync(user)))
        {
            // Don't reveal that the user does not exist or is not confirmed
            return Ok(new { message = "If your email is registered and confirmed, you will receive a password reset link." });
        }

        var token = await _userManager.GeneratePasswordResetTokenAsync(user);
        var resetLink = $"http://localhost:5173/reset-password?email={System.Net.WebUtility.UrlEncode(user.Email)}&token={System.Net.WebUtility.UrlEncode(token)}";

        await _emailService.SendEmailAsync(
            user.Name,
            user.Email!,
            "Redefinição de Senha - Arranjo Fácil",
            $"<p>Para redefinir sua senha, clique <a href='{resetLink}'>aqui</a>.</p>");

        return Ok(new { message = "If your email is registered and confirmed, you will receive a password reset link." });
    }

    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordDto dto)
    {
        var user = await _userManager.FindByEmailAsync(dto.Email);
        if (user == null)
            return BadRequest("Invalid request");

        var result = await _userManager.ResetPasswordAsync(user, dto.Token, dto.NewPassword);
        if (result.Succeeded)
        {
            await _emailService.SendEmailAsync(
                user.Name,
                user.Email!,
                "Senha Alterada - Arranjo Fácil",
                $"<p>Sua senha foi alterada com sucesso.</p>");

            return Ok(new { message = "Password reset successfully" });
        }

        return BadRequest(result.Errors);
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
                    EmailConfirmed = true // Google users are automatically confirmed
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
