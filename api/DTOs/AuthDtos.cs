namespace ArranjoFacil.API.DTOs;

public class RegisterDto
{
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public bool AcceptTerms { get; set; }
    /// <summary>Honeypot anti-bot: deve vir vazio.</summary>
    public string? Website { get; set; }
}

public class LoginDto
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

public class AuthResponseDto
{
    public string Token { get; set; } = string.Empty;
    public string RefreshToken { get; set; } = string.Empty;
    public UserDto User { get; set; } = new();
}

public class UserDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Avatar { get; set; }
    public string? Bio { get; set; }
    public List<string> Favorites { get; set; } = new();
    public int Followers { get; set; }
    public int Following { get; set; }
    public bool IsFollowing { get; set; }
    public string Role { get; set; } = "user";
    /// <summary>False para quem entrou só com o Google (ainda não criou senha).</summary>
    public bool HasPassword { get; set; }
}

public class RefreshTokenDto
{
    public string AccessToken { get; set; } = string.Empty;
    public string RefreshToken { get; set; } = string.Empty;
}

public class UpdateUserDto
{
    public string Name { get; set; } = string.Empty;
    public string? Bio { get; set; }
    public string? Avatar { get; set; }
    public string? Username { get; set; }
}

public class ConfirmEmailDto
{
    public string UserId { get; set; } = string.Empty;
    public string Token { get; set; } = string.Empty;
}

public class ResendConfirmationEmailDto
{
    public string Email { get; set; } = string.Empty;
}

public class ForgotPasswordDto
{
    public string Email { get; set; } = string.Empty;
}

public class ResetPasswordDto
{
    public string Email { get; set; } = string.Empty;
    public string Token { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}

public class LogoutDto
{
    public string? RefreshToken { get; set; }
}

public class ChangePasswordDto
{
    /// <summary>Senha atual. Contas criadas só com o Google (sem senha) deixam vazio.</summary>
    public string? CurrentPassword { get; set; }
    public string NewPassword { get; set; } = string.Empty;
}

public class ChangeEmailDto
{
    public string NewEmail { get; set; } = string.Empty;
    /// <summary>Senha atual, para confirmar que é o dono (contas só com Google deixam vazio).</summary>
    public string? Password { get; set; }
}

public class ConfirmEmailChangeDto
{
    public string UserId { get; set; } = string.Empty;
    public string NewEmail { get; set; } = string.Empty;
    public string Token { get; set; } = string.Empty;
}
