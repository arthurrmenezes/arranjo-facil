using ArranjoFacil.API.Data;
using ArranjoFacil.API.DTOs;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using System.Net;
using System.Security.Claims;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly SignInManager<ApplicationUser> _signInManager;
    private readonly TokenService _tokenService;
    private readonly SessionService _sessions;
    private readonly ApplicationDbContext _context;
    private readonly IEmailService _emailService;
    private readonly ModerationService _moderation;
    private readonly IConfiguration _config;
    private readonly ILogger<AuthController> _logger;
    private readonly LoginGuard _loginGuard;
    private readonly EmailThrottle _throttle;
    private readonly KeyedLocks _locks;

    // Mensagem única para cadastro: não revela se o e-mail já tem conta
    private const string RegisterOkMessage = "Cadastro recebido! Confira seu e-mail para confirmar a conta.";
    private const string InvalidCredentials = "E-mail ou senha incorretos.";

    public AuthController(
        UserManager<ApplicationUser> userManager,
        SignInManager<ApplicationUser> signInManager,
        TokenService tokenService,
        SessionService sessions,
        ApplicationDbContext context,
        IEmailService emailService,
        ModerationService moderation,
        IConfiguration config,
        ILogger<AuthController> logger,
        LoginGuard loginGuard,
        EmailThrottle throttle,
        KeyedLocks locks)
    {
        _userManager = userManager;
        _signInManager = signInManager;
        _tokenService = tokenService;
        _sessions = sessions;
        _context = context;
        _emailService = emailService;
        _moderation = moderation;
        _config = config;
        _logger = logger;
        _loginGuard = loginGuard;
        _throttle = throttle;
        _locks = locks;
    }

    /// <summary>URL do site (config "App:FrontendUrl"), usada nos links dos emails.</summary>
    private string FrontendUrl => (_config["App:FrontendUrl"] ?? "http://localhost:5173").TrimEnd('/');

    private static string LockoutMessage(ApplicationUser user)
    {
        if (user.BannedAt == null)
            return LoginGuard.LockedMessage;

        var permanent = user.LockoutEnd == null || user.LockoutEnd > DateTimeOffset.UtcNow.AddYears(50);
        var until = permanent ? "permanentemente" : $"até {user.LockoutEnd!.Value.ToLocalTime():dd/MM/yyyy HH:mm}";
        var reason = string.IsNullOrWhiteSpace(user.BanReason) ? "" : $" Motivo: {user.BanReason}.";
        return $"Sua conta foi suspensa {until} por violar as diretrizes da comunidade.{reason}";
    }

    private Task<ApplicationUser?> FindByEmailAsync(string? email)
    {
        if (string.IsNullOrWhiteSpace(email)) return Task.FromResult<ApplicationUser?>(null);
        var normalized = _userManager.NormalizeEmail(email.Trim());
        // Busca pelo e-mail normalizado: "Arthur@…" e "arthur@…" são a mesma conta
        return _userManager.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalized);
    }

    private async Task<UserDto> BuildUserDto(ApplicationUser user) => new()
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
        Role = await _userManager.IsInRoleAsync(user, Roles.Admin) ? "admin" : "user",
        HasPassword = await _userManager.HasPasswordAsync(user),
    };

    /// <summary>Cria a sessão deste aparelho e devolve tokens + dados do usuário.</summary>
    private async Task<AuthResponseDto> IssueAsync(ApplicationUser user)
    {
        user.LastLoginAt = DateTime.UtcNow;
        user.LastSeenAt = DateTime.UtcNow;
        await _userManager.UpdateAsync(user);

        return new AuthResponseDto
        {
            Token = _tokenService.GenerateToken(user, await _userManager.GetRolesAsync(user)),
            RefreshToken = await _sessions.CreateAsync(user.Id, HttpContext),
            User = await BuildUserDto(user),
        };
    }

    private async Task SendConfirmationEmail(ApplicationUser user)
    {
        // Limite por destinatário: quem pede vários reenvios (ou vários IPs pedindo pelo mesmo endereço) não enche a caixa dos outros
        if (!_throttle.TryAcquire(user.Email)) return;
        var token = await _userManager.GenerateEmailConfirmationTokenAsync(user);
        var link = $"{FrontendUrl}/confirm-email?userId={Uri.EscapeDataString(user.Id)}&token={Uri.EscapeDataString(token)}";
        await _emailService.SendEmailAsync(user.Name, user.Email!, "Confirme seu e-mail - Arranjo Fácil",
            $"<h2 style='margin:0 0 12px'>Boas-vindas ao Arranjo Fácil!</h2>" +
            $"<p>Olá, {WebUtility.HtmlEncode(user.Name)}. Confirme seu e-mail para começar a usar sua conta:</p>" +
            $"<p><a href='{link}' style='display:inline-block;background:#0f1412;color:#ffffff;padding:12px 18px;border-radius:999px;text-decoration:none'>Confirmar e-mail</a></p>");
    }

    [HttpPost("register")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Register(RegisterDto dto)
    {
        // Honeypot: campo invisível que só robôs preenchem. Fingimos sucesso.
        if (!string.IsNullOrEmpty(dto.Website)) return Ok(new { message = RegisterOkMessage });

        if (!dto.AcceptTerms)
            return BadRequest("Você precisa aceitar os Termos de Uso e as Diretrizes da Comunidade.");

        var email = dto.Email?.Trim() ?? "";
        var username = dto.Username?.Trim() ?? "";
        var name = dto.Name?.Trim() ?? "";

        if (name.Length is < 2 or > 80) return BadRequest("Informe um nome entre 2 e 80 caracteres.");
        if (username.Length is < 3 or > 30) return BadRequest("O nome de usuário deve ter entre 3 e 30 caracteres.");
        if (email.Length > 254) return BadRequest("E-mail inválido.");

        if (_moderation.IsDisposableEmail(email))
            return BadRequest("E-mails temporários ou descartáveis não são aceitos. Use um e-mail permanente.");

        if (_moderation.FindBlockedWord(name, username) != null)
            return BadRequest("Nome ou nome de usuário contém termos não permitidos.");

        // Dois cadastros do mesmo e-mail ao mesmo tempo passariam juntos pela conferência abaixo e criariam duas contas:
        // aqui eles entram um de cada vez
        using var registrationLock = await _locks.AcquireAsync("register:" + _userManager.NormalizeEmail(email));

        var normalizedUser = _userManager.NormalizeName(username);
        if (await _userManager.Users.AnyAsync(u => u.NormalizedUserName == normalizedUser))
            return BadRequest("Este nome de usuário já está em uso.");

        // E-mail já cadastrado: avisa o dono por e-mail e responde igual ao sucesso,
        // para não revelar quais e-mails têm conta.
        var existing = await FindByEmailAsync(email);
        if (existing != null)
        {
            // Limite por destinatário: a resposta é a mesma, mas o dono do e-mail não recebe uma enxurrada de avisos
            if (!_throttle.TryAcquire(existing.Email)) return Ok(new { message = RegisterOkMessage });
            try
            {
                await _emailService.SendEmailAsync(existing.Name, existing.Email!, "Tentativa de cadastro com seu e-mail - Arranjo Fácil",
                    $"<p>Alguém tentou criar uma conta no Arranjo Fácil com este e-mail, mas você já tem uma.</p>" +
                    $"<p>Se foi você e esqueceu a senha, <a href='{FrontendUrl}/forgot-password'>redefina aqui</a>. Se não foi, ignore esta mensagem.</p>");
            }
            catch (Exception ex) { _logger.LogWarning(ex, "Falha ao avisar cadastro duplicado"); }
            return Ok(new { message = RegisterOkMessage });
        }

        var user = new ApplicationUser { UserName = username, Email = email, Name = name, AcceptedTermsAt = DateTime.UtcNow };
        IdentityResult result;
        try { result = await _userManager.CreateAsync(user, dto.Password); }
        catch (DbUpdateException ex) when (DbErrors.IsUniqueViolation(ex))
        {
            // Outro cadastro com o mesmo username terminou no mesmo instante
            return BadRequest("Este nome de usuário já está em uso.");
        }
        if (!result.Succeeded)
            return BadRequest(string.Join(" ", result.Errors.Select(e => e.Description)));

        try { await SendConfirmationEmail(user); }
        catch (Exception ex) { _logger.LogError(ex, "Falha ao enviar confirmação de cadastro"); }

        return Ok(new { message = RegisterOkMessage });
    }

    [HttpPost("login")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponseDto>> Login(LoginDto dto)
    {
        var user = await FindByEmailAsync(dto.Email);

        // Mesmo caminho para e-mail que existe e e-mail que não existe: mesma demora, mesmas tentativas até bloquear,
        // mesma mensagem. A senha é conferida ANTES de revelar qualquer coisa sobre a conta.
        var check = await _loginGuard.CheckAsync(user, dto.Email, dto.Password);
        if (check == PasswordCheck.LockedOut) return Unauthorized(user == null ? LoginGuard.LockedMessage : LockoutMessage(user));
        if (check != PasswordCheck.Ok) return Unauthorized(InvalidCredentials);
        if (user == null) return Unauthorized(InvalidCredentials);

        if (!await _userManager.IsEmailConfirmedAsync(user))
            return Unauthorized("Seu e-mail ainda não foi confirmado. Confira sua caixa de entrada (e o spam).");

        return Ok(await IssueAsync(user));
    }

    [HttpPost("confirm-email")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ConfirmEmail([FromBody] ConfirmEmailDto dto)
    {
        var user = string.IsNullOrWhiteSpace(dto.UserId) ? null : await _userManager.FindByIdAsync(dto.UserId);
        if (user == null) return BadRequest("Link de confirmação inválido ou expirado.");

        var result = await _userManager.ConfirmEmailAsync(user, dto.Token ?? "");
        return result.Succeeded
            ? Ok(new { message = "E-mail confirmado com sucesso." })
            : BadRequest("Link de confirmação inválido ou expirado.");
    }

    [HttpPost("resend-confirmation-email")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResendConfirmationEmail([FromBody] ResendConfirmationEmailDto dto)
    {
        const string msg = "Se o e-mail estiver cadastrado e ainda não confirmado, você receberá um novo link.";
        var user = await FindByEmailAsync(dto.Email);
        if (user != null && !await _userManager.IsEmailConfirmedAsync(user))
        {
            try { await SendConfirmationEmail(user); }
            catch (Exception ex) { _logger.LogError(ex, "Falha ao reenviar confirmação"); }
        }
        return Ok(new { message = msg });
    }

    [HttpPost("forgot-password")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordDto dto)
    {
        const string msg = "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.";
        var user = await FindByEmailAsync(dto.Email);
        if (user == null || !await _userManager.IsEmailConfirmedAsync(user)) return Ok(new { message = msg });

        // Limite por destinatário (a resposta é a mesma, para não revelar nada)
        if (!_throttle.TryAcquire(user.Email)) return Ok(new { message = msg });

        var token = await _userManager.GeneratePasswordResetTokenAsync(user);
        var link = $"{FrontendUrl}/reset-password?email={Uri.EscapeDataString(user.Email!)}&token={Uri.EscapeDataString(token)}";
        try
        {
            await _emailService.SendEmailAsync(user.Name, user.Email!, "Redefinição de senha - Arranjo Fácil",
                $"<p>Recebemos um pedido para redefinir a senha da sua conta.</p>" +
                $"<p><a href='{link}' style='display:inline-block;background:#0f1412;color:#ffffff;padding:12px 18px;border-radius:999px;text-decoration:none'>Redefinir senha</a></p>" +
                $"<p style='color:#6b7280;font-size:13px'>Se não foi você, ignore este e-mail: sua senha continua a mesma.</p>");
        }
        catch (Exception ex) { _logger.LogError(ex, "Falha ao enviar redefinição de senha"); }

        return Ok(new { message = msg });
    }

    [HttpPost("reset-password")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordDto dto)
    {
        var user = await FindByEmailAsync(dto.Email);
        if (user == null) return BadRequest("Link de redefinição inválido ou expirado.");

        var result = await _userManager.ResetPasswordAsync(user, dto.Token ?? "", dto.NewPassword ?? "");
        if (!result.Succeeded)
        {
            var invalidToken = result.Errors.Any(e => e.Code == "InvalidToken");
            return BadRequest(invalidToken
                ? "Link de redefinição inválido ou expirado."
                : string.Join(" ", result.Errors.Select(e => e.Description)));
        }

        // Senha nova: encerra todas as sessões abertas (inclusive de quem tinha a senha antiga)
        await _sessions.RevokeAllAsync(user.Id, "password-reset");
        await _userManager.ResetAccessFailedCountAsync(user);

        try
        {
            await _emailService.SendEmailAsync(user.Name, user.Email!, "Sua senha foi alterada - Arranjo Fácil",
                "<p>A senha da sua conta foi alterada e você foi desconectado de todos os aparelhos.</p>" +
                $"<p>Se não foi você, <a href='{FrontendUrl}/forgot-password'>redefina a senha agora</a>.</p>");
        }
        catch (Exception ex) { _logger.LogWarning(ex, "Falha ao avisar troca de senha"); }

        return Ok(new { message = "Senha redefinida com sucesso. Entre com a nova senha." });
    }

    [HttpPost("google")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponseDto>> GoogleLogin([FromBody] GoogleLoginDto dto)
    {
        // Só aceita tokens emitidos para O NOSSO app (audience = Client ID).
        // Sem Client ID configurado, o login com Google fica desligado.
        var clientId = _config["Google:ClientId"];
        if (string.IsNullOrWhiteSpace(clientId))
            return StatusCode(StatusCodes.Status503ServiceUnavailable, "O login com Google não está disponível no momento.");

        Google.Apis.Auth.GoogleJsonWebSignature.Payload payload;
        try
        {
            payload = await Google.Apis.Auth.GoogleJsonWebSignature.ValidateAsync(dto.Token,
                new Google.Apis.Auth.GoogleJsonWebSignature.ValidationSettings { Audience = new[] { clientId } });
        }
        catch (Exception ex)
        {
            _logger.LogInformation(ex, "Token do Google recusado");
            return Unauthorized("Não foi possível entrar com o Google. Tente novamente.");
        }

        if (!payload.EmailVerified || string.IsNullOrWhiteSpace(payload.Email))
            return Unauthorized("Sua conta Google não tem um e-mail verificado.");

        var user = await FindByEmailAsync(payload.Email);
        if (user == null)
        {
            user = new ApplicationUser
            {
                UserName = await GenerateUniqueUsernameAsync(GenerateBaseUsername(payload.Name, payload.Email)),
                Email = payload.Email,
                Name = string.IsNullOrWhiteSpace(payload.Name) ? payload.Email.Split('@')[0] : payload.Name,
                Avatar = payload.Picture,
                EmailConfirmed = true, // o Google já verificou o e-mail
                AcceptedTermsAt = DateTime.UtcNow // aceite exibido junto ao botão do Google
            };
            var result = await _userManager.CreateAsync(user);
            if (!result.Succeeded)
                return BadRequest(string.Join(" ", result.Errors.Select(e => e.Description)));
        }
        else
        {
            if (user.BannedAt != null && await _userManager.IsLockedOutAsync(user)) return Unauthorized(LockoutMessage(user));

            // O Google verificou o e-mail: conta pendente de confirmação fica confirmada
            if (!user.EmailConfirmed) user.EmailConfirmed = true;
            // Só troca a foto se a pessoa não tiver enviado uma própria
            if (user.Avatar != payload.Picture && (user.Avatar == null || user.Avatar.StartsWith("https://lh3.googleusercontent.com/")))
                user.Avatar = payload.Picture;
        }

        return Ok(await IssueAsync(user));
    }

    [HttpPost("refresh")]
    [EnableRateLimiting("auth-refresh")]
    public async Task<ActionResult<AuthResponseDto>> Refresh(RefreshTokenDto dto)
    {
        var (result, userId, newToken) = await _sessions.RotateAsync(dto.RefreshToken, HttpContext);

        // Compatibilidade: sessões criadas antes desta versão (token guardado no usuário)
        if (result == RefreshResult.Invalid && userId == null)
            (userId, newToken) = await MigrateLegacySessionAsync(dto);

        if (userId == null || newToken == null)
            return Unauthorized("Sua sessão expirou. Entre novamente.");

        var user = await _userManager.FindByIdAsync(userId);
        if (user == null) return Unauthorized("Sua sessão expirou. Entre novamente.");

        if (await _userManager.IsLockedOutAsync(user) && user.BannedAt != null)
        {
            await _sessions.RevokeAllAsync(user.Id, "banned");
            return Unauthorized(LockoutMessage(user));
        }

        return Ok(new AuthResponseDto
        {
            Token = _tokenService.GenerateToken(user, await _userManager.GetRolesAsync(user)),
            RefreshToken = newToken,
            User = await BuildUserDto(user),
        });
    }

    private async Task<(string? userId, string? token)> MigrateLegacySessionAsync(RefreshTokenDto dto)
    {
        var principal = _tokenService.GetPrincipalFromExpiredToken(dto.AccessToken);
        var id = principal?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (id == null || string.IsNullOrEmpty(dto.RefreshToken)) return (null, null);

        var user = await _userManager.FindByIdAsync(id);
        if (user?.RefreshToken == null || user.RefreshToken != dto.RefreshToken || user.RefreshTokenExpiryTime <= DateTime.UtcNow)
            return (null, null);

        user.RefreshToken = null;
        user.RefreshTokenExpiryTime = null;
        await _userManager.UpdateAsync(user);
        return (user.Id, await _sessions.CreateAsync(user.Id, HttpContext));
    }

    /// <summary>Sai deste aparelho (encerra a sessão do refresh token informado).</summary>
    [HttpPost("logout")]
    [EnableRateLimiting("auth-refresh")]
    public async Task<IActionResult> Logout([FromBody] LogoutDto dto)
    {
        await _sessions.RevokeAsync(dto.RefreshToken ?? "");
        return NoContent();
    }

    /// <summary>Sai de todos os aparelhos.</summary>
    /// <summary>
    /// Troca a senha de quem está logado. Exige a senha atual (contas só com Google podem criar uma senha).
    /// Encerra as sessões dos outros aparelhos e devolve uma sessão nova para este.
    /// Erros usam 400, nunca 401: o site trata 401 como sessão vencida.
    /// </summary>
    [HttpPost("change-password")]
    [Authorize]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponseDto>> ChangePassword([FromBody] ChangePasswordDto dto)
    {
        var user = await _userManager.FindByIdAsync(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "");
        if (user == null) return Unauthorized();

        IdentityResult result;
        if (await _userManager.HasPasswordAsync(user))
        {
            if (string.IsNullOrEmpty(dto.CurrentPassword)) return BadRequest("Informe a senha atual.");
            // Conta nas tentativas erradas: sem isso, quem roubasse uma sessão poderia adivinhar a senha à vontade
            var check = await _loginGuard.CheckAsync(user, user.Email, dto.CurrentPassword);
            if (check == PasswordCheck.LockedOut) return BadRequest("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
            if (check != PasswordCheck.Ok) return BadRequest("Senha atual incorreta.");
            if (dto.CurrentPassword == dto.NewPassword) return BadRequest("A nova senha deve ser diferente da atual.");
            result = await _userManager.ChangePasswordAsync(user, dto.CurrentPassword, dto.NewPassword);
        }
        else
        {
            result = await _userManager.AddPasswordAsync(user, dto.NewPassword);
        }

        if (!result.Succeeded) return BadRequest(string.Join(" ", result.Errors.Select(e => e.Description)));

        await _userManager.ResetAccessFailedCountAsync(user);
        await _sessions.RevokeAllAsync(user.Id, "password-change");

        try
        {
            await _emailService.SendEmailAsync(user.Name, user.Email!, "Sua senha foi alterada - Arranjo Fácil",
                "<p>A senha da sua conta foi alterada e os outros aparelhos foram desconectados.</p>" +
                $"<p>Se não foi você, <a href='{FrontendUrl}/forgot-password'>redefina a senha agora</a>.</p>");
        }
        catch (Exception ex) { _logger.LogWarning(ex, "Falha ao avisar troca de senha"); }

        return await IssueAsync(user);
    }

    /// <summary>
    /// Pede a troca de e-mail: manda um link para o NOVO endereço. O e-mail só muda quando o link é aberto.
    /// A resposta é a mesma se o e-mail já estiver em uso, para não revelar quem tem conta.
    /// </summary>
    [HttpPost("change-email")]
    [Authorize]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ChangeEmail([FromBody] ChangeEmailDto dto)
    {
        const string msg = "Enviamos um link de confirmação para o novo e-mail. A troca só vale depois que você abrir o link.";
        var user = await _userManager.FindByIdAsync(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "");
        if (user == null) return Unauthorized();

        var newEmail = dto.NewEmail?.Trim() ?? "";
        if (newEmail.Length is < 5 or > 254 || !System.Net.Mail.MailAddress.TryCreate(newEmail, out var parsed) || parsed.Address != newEmail)
            return BadRequest("E-mail inválido.");
        if (_moderation.IsDisposableEmail(newEmail))
            return BadRequest("E-mails temporários ou descartáveis não são aceitos. Use um e-mail permanente.");
        if (string.Equals(newEmail, user.Email, StringComparison.OrdinalIgnoreCase))
            return BadRequest("Este já é o e-mail da sua conta.");

        if (await _userManager.HasPasswordAsync(user))
        {
            if (string.IsNullOrEmpty(dto.Password)) return BadRequest("Informe sua senha para trocar o e-mail.");
            var check = await _loginGuard.CheckAsync(user, user.Email, dto.Password);
            if (check == PasswordCheck.LockedOut) return BadRequest("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
            if (check != PasswordCheck.Ok) return BadRequest("Senha incorreta.");
        }

        // Cada conta pode pedir poucas trocas por hora (o pedido manda e-mail para um endereço que não é o dela)
        if (!_throttle.TryAcquireKey("change-email:" + user.Id, 3, 10))
            return StatusCode(StatusCodes.Status429TooManyRequests, "Você pediu a troca de e-mail muitas vezes. Tente novamente mais tarde.");

        if (await FindByEmailAsync(newEmail) != null) return Ok(new { message = msg });

        try
        {
            var token = await _userManager.GenerateChangeEmailTokenAsync(user, newEmail);
            var link = $"{FrontendUrl}/confirm-new-email?userId={Uri.EscapeDataString(user.Id)}&email={Uri.EscapeDataString(newEmail)}&token={Uri.EscapeDataString(token)}";
            // Limite por destinatário: o mesmo endereço não recebe uma enxurrada de pedidos (a resposta continua igual)
            if (_throttle.TryAcquire(newEmail))
            {
                await _emailService.SendEmailAsync(user.Name, newEmail, "Confirme seu novo e-mail - Arranjo Fácil",
                    $"<p>Olá, {WebUtility.HtmlEncode(user.Name)}. Você pediu para usar este endereço na sua conta do Arranjo Fácil.</p>" +
                    $"<p><a href='{link}' style='display:inline-block;background:#0f1412;color:#ffffff;padding:12px 18px;border-radius:999px;text-decoration:none'>Confirmar novo e-mail</a></p>" +
                    "<p style='color:#6b7280;font-size:13px'>Se não foi você, ignore este e-mail: nada será alterado.</p>");
            }
            // Avisa o e-mail atual, para o dono perceber se alguém mexeu na conta
            if (_throttle.TryAcquire(user.Email))
            {
                await _emailService.SendEmailAsync(user.Name, user.Email!, "Pedido de troca de e-mail - Arranjo Fácil",
                    "<p>Foi pedida a troca do e-mail da sua conta. Ela só vale quando o link enviado ao novo endereço for aberto.</p>" +
                    $"<p>Se não foi você, <a href='{FrontendUrl}/forgot-password'>redefina a senha agora</a>.</p>");
            }
        }
        catch (Exception ex) { _logger.LogError(ex, "Falha ao enviar troca de e-mail"); }

        return Ok(new { message = msg });
    }

    /// <summary>Conclui a troca de e-mail com o link recebido no novo endereço.</summary>
    [HttpPost("confirm-email-change")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ConfirmEmailChange([FromBody] ConfirmEmailChangeDto dto)
    {
        const string invalid = "Link inválido ou expirado.";
        var user = string.IsNullOrWhiteSpace(dto.UserId) ? null : await _userManager.FindByIdAsync(dto.UserId);
        if (user == null || string.IsNullOrWhiteSpace(dto.NewEmail)) return BadRequest(invalid);

        var oldEmail = user.Email!;
        var result = await _userManager.ChangeEmailAsync(user, dto.NewEmail.Trim(), dto.Token ?? "");
        if (!result.Succeeded) return BadRequest(invalid);

        // Quem tinha o e-mail antigo perde o acesso: encerra todas as sessões
        await _sessions.RevokeAllAsync(user.Id, "email-change");

        try
        {
            await _emailService.SendEmailAsync(user.Name, oldEmail, "Seu e-mail foi alterado - Arranjo Fácil",
                $"<p>O e-mail da sua conta foi trocado para {WebUtility.HtmlEncode(user.Email!)}.</p>" +
                "<p>Se não foi você, entre em contato com o suporte.</p>");
        }
        catch (Exception ex) { _logger.LogWarning(ex, "Falha ao avisar troca de e-mail"); }

        return Ok(new { message = "E-mail alterado com sucesso. Entre novamente com o novo e-mail." });
    }

    [HttpPost("logout-all")]
    [Authorize]
    public async Task<IActionResult> LogoutAll()
    {
        var id = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        await _sessions.RevokeAllAsync(id, "logout-all");
        return NoContent();
    }

    /// <summary>Aparelhos conectados à conta.</summary>
    [HttpGet("sessions")]
    [Authorize]
    public async Task<IActionResult> Sessions()
    {
        var id = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var now = DateTime.UtcNow;
        var list = await _context.UserSessions.AsNoTracking()
            .Where(s => s.UserId == id && s.RevokedAt == null && s.ExpiresAt > now)
            .OrderByDescending(s => s.LastUsedAt)
            .Select(s => new { s.Id, s.UserAgent, s.CreatedAt, s.LastUsedAt })
            .ToListAsync();
        return Ok(list);
    }

    [HttpDelete("sessions/{sessionId:guid}")]
    [Authorize]
    public async Task<IActionResult> RevokeSession(Guid sessionId)
    {
        var id = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var changed = await _context.UserSessions
            .Where(s => s.Id == sessionId && s.UserId == id && s.RevokedAt == null)
            .ExecuteUpdateAsync(u => u.SetProperty(s => s.RevokedAt, DateTime.UtcNow).SetProperty(s => s.RevokedReason, "user"));
        return changed == 0 ? NotFound() : NoContent();
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<UserDto>> Me()
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId == null) return Unauthorized();

        var user = await _userManager.FindByIdAsync(userId);
        if (user == null) return NotFound();

        if (await _userManager.IsLockedOutAsync(user) && user.BannedAt != null) return Unauthorized(LockoutMessage(user));

        // Marca atividade (no máximo 1 escrita a cada 10 min)
        if (user.LastSeenAt == null || user.LastSeenAt < DateTime.UtcNow.AddMinutes(-10))
        {
            user.LastSeenAt = DateTime.UtcNow;
            await _userManager.UpdateAsync(user);
        }

        return Ok(await BuildUserDto(user));
    }

    private static string GenerateBaseUsername(string? name, string email)
    {
        static string Clean(string s)
        {
            // Remove acentos e mantém só letras a-z e números
            var d = s.ToLowerInvariant().Normalize(System.Text.NormalizationForm.FormD);
            return new string(d.Where(c => c is >= 'a' and <= 'z' or >= '0' and <= '9').ToArray());
        }

        var fromName = string.IsNullOrWhiteSpace(name) ? "" : Clean(name);
        var baseName = fromName.Length >= 3 ? fromName : Clean(email.Split('@')[0]);
        if (baseName.Length < 3) baseName = "musico" + baseName;
        return baseName.Length > 24 ? baseName[..24] : baseName;
    }

    private async Task<string> GenerateUniqueUsernameAsync(string baseUsername)
    {
        var username = baseUsername;
        for (var counter = 1; counter <= 1000; counter++)
        {
            var normalized = _userManager.NormalizeName(username);
            if (!ReservedUsernameValidator.IsReserved(username) && !await _userManager.Users.AnyAsync(u => u.NormalizedUserName == normalized))
                return username;
            username = $"{baseUsername}{counter}";
        }
        return $"{baseUsername}{Guid.NewGuid().ToString("N")[..6]}";
    }
}
