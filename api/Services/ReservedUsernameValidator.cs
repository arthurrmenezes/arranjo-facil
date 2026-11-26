using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Identity;

namespace ArranjoFacil.API.Services;

/// <summary>
/// Perfis abrem em arranjo-facil.com/&lt;username&gt;, então o username não pode ser igual
/// a uma página do site. Vale para cadastro, edição de perfil, painel admin e login com Google.
/// </summary>
public class ReservedUsernameValidator : IUserValidator<ApplicationUser>
{
    private static readonly HashSet<string> Reserved = new(StringComparer.OrdinalIgnoreCase)
    {
        // Rotas atuais do frontend
        "admin", "api", "cifras", "playlists", "play", "users", "user", "profile", "settings", "search",
        "login", "signup", "logout", "politicas", "forgot-password", "reset-password", "confirm-email",
        "registration-success", "assets", "static", "favicon.ico", "robots.txt", "sitemap.xml",
        // Reservados para o futuro / para evitar se passar pelo site
        "arranjofacil", "arranjo", "suporte", "support", "ajuda", "help", "sobre", "about", "contato",
        "contact", "termos", "privacidade", "diretrizes", "explorar", "explore", "repertorios", "artistas",
        "artista", "app", "www", "root", "moderador", "moderacao", "staff", "oficial", "null", "undefined",
    };

    public static bool IsReserved(string? username) => username != null && Reserved.Contains(username.Trim());

    public Task<IdentityResult> ValidateAsync(UserManager<ApplicationUser> manager, ApplicationUser user) =>
        Task.FromResult(IsReserved(user.UserName)
            ? IdentityResult.Failed(new IdentityError { Code = "ReservedUserName", Description = "Este nome de usuário não está disponível." })
            : IdentityResult.Success);
}
