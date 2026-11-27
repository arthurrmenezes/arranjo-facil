using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Identity;

namespace ArranjoFacil.API.Services;

/// <summary>
/// Recusa as senhas mais usadas (listas públicas de vazamentos) e senhas iguais ao e-mail ou ao username.
/// Vale para cadastro, redefinição e definição de senha pelo admin.
/// </summary>
public class CommonPasswordValidator : IPasswordValidator<ApplicationUser>
{
    private static readonly HashSet<string> Common = new(StringComparer.OrdinalIgnoreCase)
    {
        "12345678", "123456789", "1234567890", "12341234", "11111111", "00000000", "87654321", "88888888",
        "password", "password1", "password123", "passw0rd", "senha123", "senha1234", "senhasenha", "minhasenha",
        "qwerty123", "qwertyuiop", "asdfghjk", "asdfghjkl", "abc12345", "abcd1234", "a1b2c3d4", "1q2w3e4r",
        "1q2w3e4r5t", "q1w2e3r4", "iloveyou", "teamo123", "brasil123", "flamengo", "corinthians", "palmeiras",
        "saopaulo", "vascodagama", "gremio123", "cruzeiro", "botafogo", "fluminense", "santos123", "jesus123",
        "jesuscristo", "deusefiel", "deuseamor", "aleluia1", "louvor123", "adoracao", "musica123", "violao123",
        "guitarra", "arranjo123", "arranjofacil", "cifras123", "admin123", "administrador", "welcome1",
        "sunshine", "princess", "football", "baseball", "superman", "batman123", "dragon123", "monkey123",
        "letmein1", "trustno1", "michael1", "123mudar", "mudar123", "trocar123", "alterar123", "estrela",
    };

    public Task<IdentityResult> ValidateAsync(UserManager<ApplicationUser> manager, ApplicationUser user, string? password)
    {
        if (string.IsNullOrEmpty(password)) return Task.FromResult(IdentityResult.Success);

        var p = password.Trim();
        var emailLocal = user.Email?.Split('@')[0];
        var tooCommon = Common.Contains(p)
            || p.Distinct().Count() <= 2 // "aaaaaaaa", "abababab"
            || (!string.IsNullOrEmpty(user.UserName) && p.Equals(user.UserName, StringComparison.OrdinalIgnoreCase))
            || (!string.IsNullOrEmpty(emailLocal) && emailLocal.Length >= 4 && p.Contains(emailLocal, StringComparison.OrdinalIgnoreCase));

        return Task.FromResult(tooCommon
            ? IdentityResult.Failed(new IdentityError { Code = "CommonPassword", Description = "Essa senha é muito comum ou fácil de adivinhar. Escolha outra." })
            : IdentityResult.Success);
    }
}
