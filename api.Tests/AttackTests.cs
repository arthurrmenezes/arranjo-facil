using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Tests.Infrastructure;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace ArranjoFacil.API.Tests;

[Collection("api")]
public class AttackTests
{
    private readonly ApiFactory _f;
    private readonly HttpClient _c;

    public AttackTests(ApiFactory f)
    {
        _f = f;
        _c = f.Client();
    }

    private async Task<Guid> CreateMusic(TestUser u, string visibility = "public", object? extra = null)
    {
        var body = new Dictionary<string, object?>
        {
            ["title"] = "Música " + Guid.NewGuid().ToString("N")[..5], ["artist"] = "Artista", ["content"] = "C   G\nLetra de teste",
            ["originalKey"] = "C", ["tuning"] = "E A D G B E", ["category"] = "MPB", ["visibility"] = visibility, ["tags"] = new[] { "teste" },
        };
        if (extra != null)
            foreach (var p in extra.GetType().GetProperties()) body[p.Name] = p.GetValue(extra);
        var res = await _c.Send(HttpMethod.Post, "/api/musics", body, u.Access);
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    // ───────── JWT forjado ─────────
    [Fact]
    public async Task Tokens_forjados_sao_recusados()
    {
        var u = await Api.NewUser(_f, _c);
        var forged = new Dictionary<string, string>
        {
            ["sem assinatura (alg none)"] = ApiFactory.MintUnsignedToken(u.Id, Roles.Admin),
            ["chave errada"] = ApiFactory.MintToken(u.Id, Roles.Admin, secret: "outra-chave-qualquer-com-mais-de-32-caracteres-123"),
            ["vencido"] = ApiFactory.MintToken(u.Id, expires: DateTime.UtcNow.AddMinutes(-5)),
            ["outro app (audience)"] = ApiFactory.MintToken(u.Id, audience: "OutroApp"),
            ["outro emissor"] = ApiFactory.MintToken(u.Id, issuer: "Atacante"),
        };
        foreach (var (name, token) in forged)
        {
            var res = await _c.Send(HttpMethod.Get, "/api/auth/me", token: token);
            Assert.True(res.StatusCode == HttpStatusCode.Unauthorized, $"token {name} foi aceito ({res.StatusCode})");
        }
        // Controle: o token legítimo funciona
        Assert.Equal(HttpStatusCode.OK, (await _c.Send(HttpMethod.Get, "/api/auth/me", token: u.Access)).StatusCode);
    }

    // ───────── Mexer no que é dos outros (IDOR) ─────────
    [Fact]
    public async Task Ninguem_edita_ou_apaga_o_que_e_dos_outros()
    {
        var dono = await Api.NewUser(_f, _c);
        var intruso = await Api.NewUser(_f, _c);
        var music = await CreateMusic(dono);
        var pl = (await (await _c.Send(HttpMethod.Post, "/api/playlists", new { title = "Repertório", visibility = "public" }, dono.Access))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var attempts = new (HttpMethod m, string url, object? body)[]
        {
            (HttpMethod.Put, $"/api/musics/{music}", new { title = "hack", artist = "hack", content = "hack" }),
            (HttpMethod.Delete, $"/api/musics/{music}", null),
            (HttpMethod.Put, $"/api/playlists/{pl}", new { title = "hack", visibility = "public" }),
            (HttpMethod.Delete, $"/api/playlists/{pl}", null),
            (HttpMethod.Put, $"/api/playlists/{pl}/order", new { musicIds = Array.Empty<Guid>() }),
            (HttpMethod.Post, $"/api/playlists/{pl}/musics/{music}", null),
            (HttpMethod.Put, $"/api/users/{dono.Id}", new { name = "hack", bio = "hack" }),
            (HttpMethod.Delete, $"/api/users/{dono.Id}", null),
        };
        foreach (var (m, url, body) in attempts)
        {
            var res = await _c.Send(m, url, body, intruso.Access);
            Assert.True(res.StatusCode == HttpStatusCode.Forbidden, $"{m} {url} deveria ser 403 e foi {res.StatusCode}");
        }
        Assert.Equal(HttpStatusCode.OK, (await _c.Send(HttpMethod.Get, $"/api/musics/{music}")).StatusCode);
    }

    [Fact]
    public async Task Cifra_privada_nao_e_lida_nem_favoritada_por_outros()
    {
        var dono = await Api.NewUser(_f, _c);
        var outro = await Api.NewUser(_f, _c);
        var music = await CreateMusic(dono, "private");

        Assert.Equal(HttpStatusCode.Forbidden, (await _c.Send(HttpMethod.Get, $"/api/musics/{music}", token: outro.Access)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _c.Send(HttpMethod.Post, $"/api/musics/{music}/favorite", token: outro.Access)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _c.Send(HttpMethod.Get, $"/api/musics/{music}", token: dono.Access)).StatusCode);
    }

    // ───────── Painel admin ─────────
    [Fact]
    public async Task Admin_so_para_quem_e_admin_no_banco()
    {
        var u = await Api.NewUser(_f, _c);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Get, "/api/admin/stats")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await _c.Send(HttpMethod.Get, "/api/admin/stats", token: u.Access)).StatusCode);

        // Token com papel Admin "inventado" (assinado certo, mas a pessoa não é admin no banco): S7
        var fakeAdmin = ApiFactory.MintToken(u.Id, Roles.Admin);
        Assert.Equal(HttpStatusCode.Forbidden, (await _c.Send(HttpMethod.Get, "/api/admin/stats", token: fakeAdmin)).StatusCode);

        // Vira admin de verdade: funciona; perde o papel: o MESMO token para de funcionar na hora
        await _f.WithScope(async sp =>
        {
            var um = sp.GetRequiredService<UserManager<ApplicationUser>>();
            var rm = sp.GetRequiredService<RoleManager<IdentityRole>>();
            if (!await rm.RoleExistsAsync(Roles.Admin)) await rm.CreateAsync(new IdentityRole(Roles.Admin));
            await um.AddToRoleAsync((await um.FindByIdAsync(u.Id))!, Roles.Admin);
        });
        var (adminToken, _) = await Api.Login(_c, u.Email, u.Password, u.Ip);
        Assert.Equal(HttpStatusCode.OK, (await _c.Send(HttpMethod.Get, "/api/admin/users", token: adminToken)).StatusCode);

        await _f.WithScope(async sp =>
        {
            var um = sp.GetRequiredService<UserManager<ApplicationUser>>();
            await um.RemoveFromRoleAsync((await um.FindByIdAsync(u.Id))!, Roles.Admin);
        });
        Assert.Equal(HttpStatusCode.Forbidden, (await _c.Send(HttpMethod.Get, "/api/admin/users", token: adminToken)).StatusCode);
    }

    [Fact]
    public async Task Usuario_banido_nao_consegue_escrever_nem_renovar_sessao()
    {
        var u = await Api.NewUser(_f, _c);
        await _f.WithScope(async sp =>
        {
            var um = sp.GetRequiredService<UserManager<ApplicationUser>>();
            var user = (await um.FindByIdAsync(u.Id))!;
            user.BannedAt = DateTime.UtcNow;
            user.BanReason = "teste";
            await um.UpdateAsync(user);
            await um.SetLockoutEndDateAsync(user, DateTimeOffset.UtcNow.AddDays(1));
        });
        var write = await _c.Send(HttpMethod.Post, "/api/playlists", new { title = "x", visibility = "public" }, u.Access);
        Assert.Equal(HttpStatusCode.Forbidden, write.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh })).StatusCode);
    }

    // ───────── Injeção e campos extras ─────────
    [Fact]
    public async Task Campos_extras_nao_alteram_contadores_nem_autor()
    {
        var u = await Api.NewUser(_f, _c);
        var outro = await Api.NewUser(_f, _c);
        var id = await CreateMusic(u, extra: new { views = 999999, likes = 999, favorites = 999, authorId = outro.Id, isHidden = false, id = Guid.Empty });
        var m = await (await _c.Send(HttpMethod.Get, $"/api/musics/{id}", token: u.Access)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(0, m.GetProperty("likes").GetInt32());
        Assert.Equal(0, m.GetProperty("favorites").GetInt32());
        Assert.True(m.GetProperty("views").GetInt32() < 10);
        Assert.Equal(u.Id, m.GetProperty("authorId").GetString());
    }

    [Theory]
    [InlineData("' OR 1=1 --")]
    [InlineData("\"; DROP TABLE \"Musics\"; --")]
    [InlineData("<script>alert(1)</script>")]
    [InlineData("%' UNION SELECT * FROM \"AspNetUsers\" --")]
    public async Task Busca_com_injecao_nao_quebra_nem_vaza(string q)
    {
        var res = await _c.Send(HttpMethod.Get, $"/api/search?q={Uri.EscapeDataString(q)}");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var text = await res.Content.ReadAsStringAsync();
        Assert.DoesNotContain("PasswordHash", text);
        Assert.DoesNotContain("@exemplo.com", text); // nenhum e-mail aparece na busca
    }

    [Fact]
    public async Task Corpo_gigante_e_recusado()
    {
        var u = await Api.NewUser(_f, _c);
        var huge = new string('x', 3 * 1024 * 1024);
        var res = await _c.Send(HttpMethod.Post, "/api/musics", new { title = "t", artist = "a", content = huge }, u.Access);
        Assert.True(res.StatusCode is HttpStatusCode.RequestEntityTooLarge or HttpStatusCode.BadRequest, $"status {res.StatusCode}");
    }

    // ───────── Uploads ─────────
    private static ByteArrayContent Bytes(byte[] b) => new(b);

    private async Task<HttpResponseMessage> Upload(TestUser u, byte[] data, string name)
    {
        var form = new MultipartFormDataContent { { Bytes(data), "file", name }, { new StringContent("avatar"), "kind" } };
        var req = Api.Req(HttpMethod.Post, "/api/images", token: u.Access);
        req.Content = form;
        return await _c.SendAsync(req);
    }

    private static byte[] Png(int w, int h) =>
        new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, (byte)'I', (byte)'H', (byte)'D', (byte)'R',
            (byte)(w >> 24), (byte)(w >> 16), (byte)(w >> 8), (byte)w, (byte)(h >> 24), (byte)(h >> 16), (byte)(h >> 8), (byte)h, 8, 6, 0, 0, 0 }
        .Concat(new byte[64]).ToArray();

    [Fact]
    public async Task Upload_recusa_arquivos_perigosos_e_aceita_imagem_valida()
    {
        var u = await Api.NewUser(_f, _c);
        var mp4 = new byte[] { 0, 0, 0, 0x18 }.Concat(Encoding.ASCII.GetBytes("ftypmp42")).Concat(new byte[500]).ToArray();
        var html = Encoding.UTF8.GetBytes("<html><script>alert(1)</script></html>");
        var svg = Encoding.UTF8.GetBytes("<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>");

        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(u, mp4, "video.jpg")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(u, html, "pagina.png")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(u, svg, "imagem.svg")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(u, Png(30000, 30000), "bomba.png")).StatusCode);

        var ok = await Upload(u, Png(256, 256), "foto.png");
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        var url = (await ok.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("url").GetString()!;
        var get = await _c.Send(HttpMethod.Get, url);
        Assert.Equal("image/png", get.Content.Headers.ContentType?.MediaType);
        Assert.Equal("nosniff", get.Headers.GetValues("X-Content-Type-Options").First());

        // Usar a imagem de OUTRA pessoa como avatar é recusado
        var outro = await Api.NewUser(_f, _c);
        var steal = await _c.Send(HttpMethod.Put, $"/api/users/{outro.Id}", new { name = "Outro", avatar = url }, outro.Access);
        Assert.Equal(HttpStatusCode.BadRequest, steal.StatusCode);
        // Link externo como avatar também
        var external = await _c.Send(HttpMethod.Put, $"/api/users/{outro.Id}", new { name = "Outro", avatar = "https://site-malicioso.test/x.png" }, outro.Access);
        Assert.Equal(HttpStatusCode.BadRequest, external.StatusCode);
    }

    // ───────── S8: denúncias de contas novas não escondem conteúdo ─────────
    [Fact]
    public async Task Tres_contas_novas_nao_conseguem_esconder_uma_cifra()
    {
        var autor = await Api.NewUser(_f, _c);
        var music = await CreateMusic(autor);
        for (var i = 0; i < 3; i++)
        {
            var troll = await Api.NewUser(_f, _c);
            (await _c.Send(HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = music.ToString(), reason = "spam" }, troll.Access)).EnsureSuccessStatusCode();
        }
        Assert.False(_f.WithDb(db => db.Musics.Single(m => m.Id == music).IsHidden));
        Assert.Equal(HttpStatusCode.OK, (await _c.Send(HttpMethod.Get, $"/api/musics/{music}")).StatusCode);
    }

    // ───────── S10 / S12 ─────────
    [Fact]
    public async Task Ranking_ignora_categoria_inventada_e_lista_de_usuarios_tem_limite()
    {
        var top = await _c.Send(HttpMethod.Get, "/api/musics/top?category=" + Uri.EscapeDataString("inventada-" + Guid.NewGuid()));
        Assert.Equal("[]", await top.Content.ReadAsStringAsync());

        for (var i = 0; i < 3; i++) await Api.NewUser(_f, _c);
        var users = await (await _c.Send(HttpMethod.Get, "/api/users?limit=100000")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(users.GetArrayLength() <= 50);
        Assert.DoesNotContain("@exemplo.com", users.GetRawText());
    }

    // ───────── Cabeçalhos, CORS e limites ─────────
    [Fact]
    public async Task Api_envia_cabecalhos_de_seguranca()
    {
        var res = await _c.Send(HttpMethod.Get, "/api/health");
        Assert.Equal("nosniff", res.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", res.Headers.GetValues("X-Frame-Options").Single());
        Assert.Contains("frame-ancestors 'none'", res.Headers.GetValues("Content-Security-Policy").Single());
        Assert.False(res.Headers.Contains("Server"));
    }

    [Fact]
    public async Task Cors_so_libera_o_site_oficial()
    {
        async Task<HttpResponseMessage> Preflight(string origin)
        {
            var req = Api.Req(HttpMethod.Options, "/api/musics");
            req.Headers.Add("Origin", origin);
            req.Headers.Add("Access-Control-Request-Method", "POST");
            req.Headers.Add("Access-Control-Request-Headers", "authorization,content-type");
            return await _c.SendAsync(req);
        }
        var evil = await Preflight("https://site-malicioso.test");
        Assert.False(evil.Headers.Contains("Access-Control-Allow-Origin"));
        var ok = await Preflight(ApiFactory.AllowedOrigin);
        Assert.Equal(ApiFactory.AllowedOrigin, ok.Headers.GetValues("Access-Control-Allow-Origin").Single());
        Assert.False(ok.Headers.Contains("Access-Control-Allow-Credentials"));
    }

    [Fact]
    public async Task Forca_bruta_no_login_e_barrada_mesmo_trocando_X_Forwarded_For()
    {
        // S3: o atacante troca o X-Forwarded-For a cada tentativa; o IP real (CF-Connecting-IP) é o mesmo
        var ip = Api.NewIp();
        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 12; i++)
        {
            var req = Api.Req(HttpMethod.Post, "/api/auth/login", new { email = "alvo@exemplo.com", password = "chute-" + i }, ip: ip);
            req.Headers.Add("X-Forwarded-For", $"203.0.113.{i}");
            statuses.Add((await _c.SendAsync(req)).StatusCode);
        }
        Assert.Contains(HttpStatusCode.TooManyRequests, statuses);
        Assert.Equal(10, statuses.Count(s => s == HttpStatusCode.Unauthorized));
    }

    [Fact]
    public async Task Excesso_de_requisicoes_de_um_visitante_e_barrado()
    {
        var ip = Api.NewIp();
        var tasks = Enumerable.Range(0, 320).Select(_ => _c.Send(HttpMethod.Get, "/api/health", ip: ip));
        var results = await Task.WhenAll(tasks);
        Assert.Contains(results, r => r.StatusCode == HttpStatusCode.TooManyRequests);
        Assert.True(results.Count(r => r.StatusCode == HttpStatusCode.OK) <= 300);
        var limited = results.First(r => r.StatusCode == HttpStatusCode.TooManyRequests);
        Assert.True(limited.Headers.Contains("Retry-After"));
    }
}
