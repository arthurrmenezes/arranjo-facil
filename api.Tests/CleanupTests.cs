using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ArranjoFacil.API.Tests.Infrastructure;

namespace ArranjoFacil.API.Tests;

[Collection("api")]
public class CleanupTests
{
    private readonly ApiFactory _f;
    private readonly HttpClient _c;

    public CleanupTests(ApiFactory f)
    {
        _f = f;
        _c = f.Client();
    }

    private static byte[] Png(int w, int h) =>
        new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, (byte)'I', (byte)'H', (byte)'D', (byte)'R',
            0, 0, (byte)(w >> 8), (byte)w, 0, 0, (byte)(h >> 8), (byte)h, 8, 6, 0, 0, 0 }.Concat(new byte[64]).ToArray();

    private async Task<string> UploadAvatar(TestUser u)
    {
        var req = Api.Req(HttpMethod.Post, "/api/images", token: u.Access);
        req.Content = new MultipartFormDataContent { { new ByteArrayContent(Png(128, 128)), "file", "foto.png" }, { new StringContent("avatar"), "kind" } };
        var res = await _c.SendAsync(req);
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("url").GetString()!;
    }

    [Fact]
    public async Task Trocar_a_foto_apaga_a_antiga_do_banco()
    {
        var u = await Api.NewUser(_f, _c);
        var first = await UploadAvatar(u);
        (await _c.Send(HttpMethod.Put, $"/api/users/{u.Id}", new { name = "Com Foto", avatar = first }, u.Access)).EnsureSuccessStatusCode();
        var second = await UploadAvatar(u);
        (await _c.Send(HttpMethod.Put, $"/api/users/{u.Id}", new { name = "Com Foto", avatar = second }, u.Access)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NotFound, (await _c.Send(HttpMethod.Get, first)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _c.Send(HttpMethod.Get, second)).StatusCode);
    }

    [Fact]
    public async Task Excluir_a_propria_conta_limpa_fotos_sessoes_e_contadores()
    {
        var autor = await Api.NewUser(_f, _c);
        var fa = await Api.NewUser(_f, _c);
        var music = (await (await _c.Send(HttpMethod.Post, "/api/musics",
            new { title = "Fav", artist = "A", content = "C\nletra", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" }, autor.Access))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        (await _c.Send(HttpMethod.Post, $"/api/musics/{music}/favorite", token: fa.Access)).EnsureSuccessStatusCode();
        var photo = await UploadAvatar(fa);

        Assert.Equal(HttpStatusCode.NoContent, (await _c.Send(HttpMethod.Delete, $"/api/users/{fa.Id}", token: fa.Access)).StatusCode);

        Assert.Equal(0, _f.WithDb(db => db.Musics.Single(m => m.Id == music).Favorites));
        Assert.Equal(HttpStatusCode.NotFound, (await _c.Send(HttpMethod.Get, photo)).StatusCode);
        Assert.False(_f.WithDb(db => db.UserSessions.Any(s => s.UserId == fa.Id)));
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = fa.Refresh })).StatusCode);
    }

    [Fact]
    public async Task Varias_denuncias_do_mesmo_item_geram_um_so_email_por_hora()
    {
        var autor = await Api.NewUser(_f, _c);
        var music = (await (await _c.Send(HttpMethod.Post, "/api/musics",
            new { title = "Denunciada", artist = "A", content = "C\nletra", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" }, autor.Access))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        // Um admin para receber os avisos
        var admin = await Api.NewUser(_f, _c);
        await _f.WithScope(async sp =>
        {
            var um = sp.GetService(typeof(Microsoft.AspNetCore.Identity.UserManager<ArranjoFacil.API.Models.ApplicationUser>)) as Microsoft.AspNetCore.Identity.UserManager<ArranjoFacil.API.Models.ApplicationUser>;
            var rm = sp.GetService(typeof(Microsoft.AspNetCore.Identity.RoleManager<Microsoft.AspNetCore.Identity.IdentityRole>)) as Microsoft.AspNetCore.Identity.RoleManager<Microsoft.AspNetCore.Identity.IdentityRole>;
            if (!await rm!.RoleExistsAsync("Admin")) await rm.CreateAsync(new Microsoft.AspNetCore.Identity.IdentityRole("Admin"));
            await um!.AddToRoleAsync((await um.FindByIdAsync(admin.Id))!, "Admin");
        });

        var before = _f.Emails.Messages.Count(m => m.To == admin.Email && m.Subject.Contains("Denúncia"));
        for (var i = 0; i < 4; i++)
        {
            var troll = await Api.NewUser(_f, _c);
            (await _c.Send(HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = music.ToString(), reason = "spam" }, troll.Access)).EnsureSuccessStatusCode();
        }
        var after = _f.Emails.Messages.Count(m => m.To == admin.Email && m.Subject.Contains("Denúncia"));
        Assert.Equal(1, after - before);
    }
}
