using System.Security.Claims;
using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ArranjoFacil.API.Services;

/// <summary>
/// Confere no banco, a cada requisição, se a pessoa ainda é admin e não está banida.
/// O papel dentro do token só é atualizado no próximo login; sem esta checagem, um admin
/// removido continuaria com acesso ao painel até o token vencer.
/// </summary>
public class RequireAdminInDbAttribute : TypeFilterAttribute
{
    public RequireAdminInDbAttribute() : base(typeof(Filter)) { }

    private class Filter : IAsyncAuthorizationFilter
    {
        private readonly UserManager<ApplicationUser> _users;
        public Filter(UserManager<ApplicationUser> users) => _users = users;

        public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
        {
            var id = context.HttpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);
            var user = id == null ? null : await _users.FindByIdAsync(id);
            if (user == null || !await _users.IsInRoleAsync(user, Roles.Admin) || await _users.IsLockedOutAsync(user))
                context.Result = new ForbidResult();
        }
    }
}
