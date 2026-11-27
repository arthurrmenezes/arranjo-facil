using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Tests.Infrastructure;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace ArranjoFacil.API.Tests.Storm;

/// <summary>
/// Base dos testes "tempestade": usuários novos e hostis tentando de tudo contra a API.
/// Cada teste afirma o comportamento SEGURO; um teste que falha é uma falha encontrada.
/// </summary>
public abstract class StormBase
{
    protected readonly ApiFactory F;
    protected readonly HttpClient C;

    protected StormBase(ApiFactory f)
    {
        F = f;
        C = f.Client();
    }

    protected static string Tag() => Guid.NewGuid().ToString("N")[..8];

    protected Task<TestUser> NewUser() => Api.NewUser(F, C);

    protected static async Task<JsonElement> Json(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    protected async Task<Guid> NewMusic(TestUser u, string visibility = "public", string? title = null, string? content = null, string? artist = null)
    {
        var res = await C.Send(HttpMethod.Post, "/api/musics", new
        {
            title = title ?? "Música " + Tag(), artist = artist ?? "Artista", content = content ?? "C   G\nLetra de teste " + Tag(),
            originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility, tags = new[] { "teste" },
        }, u.Access);
        Assert.True(res.IsSuccessStatusCode, $"criar música falhou: {(int)res.StatusCode} {await res.Content.ReadAsStringAsync()}");
        return (await Json(res)).GetProperty("id").GetGuid();
    }

    protected async Task<Guid> NewPlaylist(TestUser u, string visibility = "public", string? title = null)
    {
        var res = await C.Send(HttpMethod.Post, "/api/playlists", new { title = title ?? "Playlist " + Tag(), description = "d", visibility }, u.Access);
        Assert.True(res.IsSuccessStatusCode, $"criar playlist falhou: {(int)res.StatusCode} {await res.Content.ReadAsStringAsync()}");
        return (await Json(res)).GetProperty("id").GetGuid();
    }

    /// <summary>Usuário comum que vira admin de verdade (no banco) e entra de novo para o token refletir o papel.</summary>
    protected async Task<TestUser> NewAdmin()
    {
        var u = await NewUser();
        await F.WithScope(async sp =>
        {
            var um = sp.GetRequiredService<UserManager<ApplicationUser>>();
            var rm = sp.GetRequiredService<RoleManager<IdentityRole>>();
            if (!await rm.RoleExistsAsync(Roles.Admin)) await rm.CreateAsync(new IdentityRole(Roles.Admin));
            await um.AddToRoleAsync((await um.FindByIdAsync(u.Id))!, Roles.Admin);
        });
        var (access, refresh) = await Api.Login(C, u.Email, u.Password, u.Ip);
        return u with { Access = access, Refresh = refresh };
    }

    /// <summary>Corpo cru (JSON quebrado, tipos errados, etc.).</summary>
    protected Task<HttpResponseMessage> Raw(HttpMethod m, string url, string? body, string contentType = "application/json", string? token = null)
    {
        var r = new HttpRequestMessage(m, url);
        if (body != null) r.Content = new StringContent(body, Encoding.UTF8, contentType);
        if (token != null) r.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        r.Headers.Add("CF-Connecting-IP", Api.NewIp());
        return C.SendAsync(r);
    }

    protected static void NotServerError(HttpResponseMessage r, string what)
    {
        Assert.True((int)r.StatusCode < 500, $"{what}: respondeu {(int)r.StatusCode}");
    }

    /// <summary>Marca o usuário como cadastrado há N dias (para simular contas "de confiança").</summary>
    protected void Backdate(string userId, int days) =>
        F.WithDb(db =>
        {
            var u = db.Users.Single(x => x.Id == userId);
            u.CreatedAt = DateTime.UtcNow.AddDays(-days);
            db.SaveChanges();
            return 0;
        });
}
