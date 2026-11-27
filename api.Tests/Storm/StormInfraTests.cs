using System.Net;
using System.Net.Http.Headers;
using System.Text;
using ArranjoFacil.API.Tests.Infrastructure;
using Xunit.Abstractions;

namespace ArranjoFacil.API.Tests.Storm;

/// <summary>Camada HTTP: corpos quebrados, métodos estranhos, caminhos hostis, cabeçalhos e limites de uso.</summary>
[Collection("api")]
public class StormInfraTests : StormBase
{
    private readonly ITestOutputHelper _out;

    public StormInfraTests(ApiFactory f, ITestOutputHelper o) : base(f) => _out = o;

    private static string Deep(int n) => new string('[', n) + new string(']', n);

    private static IEnumerable<(string name, HttpContent content)> BadBodies()
    {
        StringContent J(string s) => new(s, Encoding.UTF8, "application/json");
        yield return ("vazio", J(""));
        yield return ("chave aberta", J("{"));
        yield return ("truncado", J("{\"title\":"));
        yield return ("lista", J("[]"));
        yield return ("null", J("null"));
        yield return ("texto", J("\"x\""));
        yield return ("número", J("123"));
        yield return ("booleano", J("true"));
        yield return ("aninhamento 5000", J(Deep(5000)));
        yield return ("número gigante", J("{\"title\":1e999,\"content\":[1e999]}"));
        yield return ("chaves repetidas", J("{\"title\":\"a\",\"title\":\"b\",\"content\":\"c\",\"content\":\"d\"}"));
        yield return ("com BOM", new StringContent("\uFEFF{\"title\":\"a\"}", new UTF8Encoding(true), "application/json"));
        yield return ("UTF-8 inválido", new ByteArrayContent(new byte[] { 0x7B, 0x22, 0x74, 0x22, 0x3A, 0x22, 0xFF, 0xFE, 0x22, 0x7D }) { Headers = { ContentType = new MediaTypeHeaderValue("application/json") } });
        yield return ("surrogate solto", J("{\"title\":\"\\ud800\",\"content\":\"\\udc00\"}"));
        yield return ("controle", J("{\"title\":\"a\\u0000b\\u0001\",\"content\":\"x\"}"));
        yield return ("texto de 5 MB", J("{\"title\":\"a\",\"artist\":\"b\",\"content\":\"" + new string('a', 5_000_000) + "\"}"));
        yield return ("tipos trocados", J("{\"title\":123,\"artist\":[],\"content\":{},\"tags\":\"x\",\"visibility\":5}"));
        yield return ("text/plain", new StringContent("{\"title\":\"a\"}", Encoding.UTF8, "text/plain"));
        yield return ("xml", new StringContent("<a><b/></a>", Encoding.UTF8, "application/xml"));
        yield return ("formulário", new FormUrlEncodedContent(new Dictionary<string, string> { ["title"] = "a" }));
        yield return ("multipart", new MultipartFormDataContent { { new StringContent("a"), "title" } });
    }

    [Fact]
    public async Task Nenhuma_rota_com_corpo_json_gera_erro_500_com_corpos_quebrados()
    {
        var u = await NewUser();
        var song = await NewMusic(u);
        var pl = await NewPlaylist(u);
        var (id, id2) = (Guid.NewGuid(), Guid.NewGuid());
        var routes = new (HttpMethod m, string url, string? token)[]
        {
            (HttpMethod.Post, "/api/auth/register", null), (HttpMethod.Post, "/api/auth/login", null), (HttpMethod.Post, "/api/auth/refresh", null),
            (HttpMethod.Post, "/api/auth/logout", null), (HttpMethod.Post, "/api/auth/forgot-password", null), (HttpMethod.Post, "/api/auth/reset-password", null),
            (HttpMethod.Post, "/api/auth/confirm-email", null), (HttpMethod.Post, "/api/auth/resend-confirmation-email", null), (HttpMethod.Post, "/api/auth/google", null),
            (HttpMethod.Post, "/api/auth/confirm-email-change", null),
            (HttpMethod.Post, "/api/auth/change-password", u.Access), (HttpMethod.Post, "/api/auth/change-email", u.Access),
            (HttpMethod.Post, "/api/musics", u.Access), (HttpMethod.Put, $"/api/musics/{song}", u.Access),
            (HttpMethod.Post, "/api/playlists", u.Access), (HttpMethod.Put, $"/api/playlists/{pl}", u.Access),
            (HttpMethod.Put, $"/api/playlists/{pl}/order", u.Access), (HttpMethod.Put, $"/api/playlists/{pl}/musics/{song}/key", u.Access),
            (HttpMethod.Post, "/api/reports", u.Access), (HttpMethod.Put, $"/api/users/{u.Id}", u.Access),
        };
        var broken = new List<string>();
        foreach (var (m, url, token) in routes)
        {
            foreach (var (name, content) in BadBodies())
            {
                var req = new HttpRequestMessage(m, url) { Content = content };
                req.Headers.Add("CF-Connecting-IP", Api.NewIp());
                if (token != null) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
                try
                {
                    var res = await C.SendAsync(req);
                    if ((int)res.StatusCode >= 500) broken.Add($"{m} {url.Split('/').Last()[..Math.Min(12, url.Split('/').Last().Length)]} [{name}] -> {(int)res.StatusCode}");
                }
                catch (Exception ex) { broken.Add($"{m} {url.Replace(id.ToString(), "{id}")} [{name}] -> {ex.GetBaseException().GetType().Name}: {ex.GetBaseException().Message[..Math.Min(70, ex.GetBaseException().Message.Length)]}"); }
            }
        }
        Assert.True(broken.Count == 0, $"{broken.Count} combinações geraram erro 500: " + string.Join(" | ", broken.Take(12)));
    }

    [Theory]
    [InlineData("TRACE"), InlineData("PATCH"), InlineData("HEAD"), InlineData("OPTIONS"), InlineData("CONNECT"), InlineData("PROPFIND"), InlineData("FOO")]
    public async Task Metodos_estranhos_nao_geram_500(string method)
    {
        foreach (var path in new[] { "/api/musics", "/api/auth/login", "/api/admin/stats", "/api/users/x", "/api/health", "/" })
        {
            var req = new HttpRequestMessage(new HttpMethod(method), path);
            req.Headers.Add("CF-Connecting-IP", Api.NewIp());
            try
            {
                var res = await C.SendAsync(req);
                Assert.True((int)res.StatusCode < 500, $"{method} {path} -> {(int)res.StatusCode}");
                // o corpo de TRACE não pode devolver a requisição (vazaria cabeçalhos como o Authorization)
                if (method == "TRACE") Assert.NotEqual("message/http", res.Content.Headers.ContentType?.MediaType);
            }
            catch (Exception ex) when (ex is not Xunit.Sdk.XunitException) { Assert.Fail($"{method} {path} -> {ex.GetBaseException().Message}"); }
        }
    }

    [Fact]
    public async Task Cabecalho_de_sobrescrever_metodo_e_ignorado()
    {
        var a = await NewUser();
        var b = await NewUser();
        var song = await NewMusic(a);
        foreach (var header in new[] { "X-HTTP-Method-Override", "X-HTTP-Method", "X-Method-Override" })
        {
            var req = Api.Req(HttpMethod.Post, $"/api/musics/{song}/favorite", token: null);
            req.Headers.Add(header, "DELETE");
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", b.Access);
            await C.SendAsync(req);
        }
        // a cifra de A existe e não foi apagada por B
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/musics/{song}")).StatusCode);
    }

    [Theory]
    [InlineData("/api/musics/../admin/stats"), InlineData("/api/musics/%2e%2e/admin/stats"), InlineData("/api//musics"), InlineData("/api/musics/%zz"),
     InlineData("/api/musics/not-a-guid"), InlineData("/api/users/%3Cscript%3Ealert(1)%3C/script%3E"), InlineData("/api/users/%2e%2e%2fadmin%2fusers"), InlineData("/api/images/%2e%2e%2f%2e%2e%2fetc%2fpasswd"),
     InlineData("/api/users/@"), InlineData("/api/users/%40%40%40"), InlineData("/api/share/musics/00000000-0000-0000-0000-000000000000"), InlineData("/api/admin/../auth/me"),
     InlineData("/API/MUSICS"), InlineData("/api/musics;jsessionid=1"), InlineData("/api/musics?x=%FF%FE")]
    public async Task Caminhos_hostis_nao_geram_500_nem_abrem_o_painel(string path)
    {
        try
        {
            var res = await C.Send(HttpMethod.Get, path);
            Assert.True((int)res.StatusCode < 500, $"{path} -> {(int)res.StatusCode}");
            if (path.Contains("admin")) Assert.NotEqual(HttpStatusCode.OK, res.StatusCode);
        }
        catch (Exception ex) when (ex is not Xunit.Sdk.XunitException) { Assert.Fail($"{path} -> {ex.GetBaseException().Message}"); }
    }

    [Fact]
    public async Task Url_gigante_e_cabecalhos_gigantes_nao_geram_500()
    {
        try
        {
            var res = await C.Send(HttpMethod.Get, "/api/search?q=" + new string('a', 40_000));
            Assert.True((int)res.StatusCode < 500, $"URL de 40 KB -> {(int)res.StatusCode}");
        }
        catch (Exception ex) when (ex is not Xunit.Sdk.XunitException) { _out.WriteLine("URL gigante: " + ex.GetBaseException().Message); }
        var req = Api.Req(HttpMethod.Get, "/api/musics");
        req.Headers.Add("X-Lixo", new string('x', 20_000));
        req.Headers.UserAgent.ParseAdd(new string('u', 5_000));
        req.Headers.Add("CF-Connecting-IP-Extra", "1.2.3.4");
        var r2 = await C.SendAsync(req);
        Assert.True((int)r2.StatusCode < 500);
    }

    // ───────── Cabeçalhos e CORS ─────────

    [Fact]
    public async Task Toda_resposta_da_api_leva_cabecalhos_de_seguranca_inclusive_nos_erros()
    {
        var u = await NewUser();
        var responses = new List<(string what, HttpResponseMessage res)>
        {
            ("200", await C.Send(HttpMethod.Get, "/api/musics")),
            ("401", await C.Send(HttpMethod.Get, "/api/auth/me")),
            ("403", await C.Send(HttpMethod.Get, "/api/admin/stats", token: u.Access)),
            ("404", await C.Send(HttpMethod.Get, $"/api/musics/{Guid.NewGuid()}")),
            ("400", await C.Send(HttpMethod.Post, "/api/auth/login", new { })),
            ("rota inexistente", await C.Send(HttpMethod.Get, "/api/nao-existe")),
        };
        foreach (var (what, res) in responses)
        {
            foreach (var h in new[] { "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Content-Security-Policy", "Permissions-Policy" })
                Assert.True(res.Headers.Contains(h), $"resposta {what} sem o cabeçalho {h}");
            Assert.False(res.Headers.Contains("X-Powered-By"), $"resposta {what} revela X-Powered-By");
            Assert.False(res.Headers.Contains("X-AspNet-Version"), $"resposta {what} revela a versão");
        }
    }

    [Theory]
    [InlineData("https://evil.example", false)]
    [InlineData("null", false)]
    [InlineData("https://arranjo-facil.vercel.app.evil.example", false)]
    [InlineData("https://evil-arranjo-facil.vercel.app", false)]
    [InlineData("http://arranjo-facil.vercel.app", false)]
    [InlineData("https://arranjo-facil.vercel.app:8443", false)]
    [InlineData(ApiFactory.AllowedOrigin, true)]
    public async Task Cors_so_libera_o_site_oficial_e_variacoes_parecidas_ficam_de_fora(string origin, bool allowed)
    {
        var pre = new HttpRequestMessage(HttpMethod.Options, "/api/musics");
        pre.Headers.Add("Origin", origin);
        pre.Headers.Add("Access-Control-Request-Method", "POST");
        pre.Headers.Add("Access-Control-Request-Headers", "authorization,content-type");
        pre.Headers.Add("CF-Connecting-IP", Api.NewIp());
        var res = await C.SendAsync(pre);
        var got = res.Headers.TryGetValues("Access-Control-Allow-Origin", out var v) ? v.First() : null;
        if (allowed) Assert.NotNull(got); else Assert.Null(got);
        Assert.False(res.Headers.Contains("Access-Control-Allow-Credentials"), "a API não usa cookies; não deve permitir credenciais");

        var get = new HttpRequestMessage(HttpMethod.Get, "/api/musics");
        get.Headers.Add("Origin", origin);
        get.Headers.Add("CF-Connecting-IP", Api.NewIp());
        var got2 = (await C.SendAsync(get)).Headers.TryGetValues("Access-Control-Allow-Origin", out var v2) ? v2.First() : null;
        if (!allowed) Assert.Null(got2);
    }

    [Fact]
    public async Task Cors_nao_libera_metodos_nem_cabecalhos_fora_da_lista()
    {
        var pre = new HttpRequestMessage(HttpMethod.Options, "/api/musics");
        pre.Headers.Add("Origin", ApiFactory.AllowedOrigin);
        pre.Headers.Add("Access-Control-Request-Method", "PATCH");
        pre.Headers.Add("Access-Control-Request-Headers", "x-custom-evil");
        pre.Headers.Add("CF-Connecting-IP", Api.NewIp());
        var res = await C.SendAsync(pre);
        var methods = res.Headers.TryGetValues("Access-Control-Allow-Methods", out var m) ? string.Join(",", m) : "";
        var headers = res.Headers.TryGetValues("Access-Control-Allow-Headers", out var h) ? string.Join(",", h) : "";
        Assert.DoesNotContain("PATCH", methods);
        Assert.DoesNotContain("x-custom-evil", headers.ToLowerInvariant());
    }

    // ───────── Limites de uso ─────────

    [Fact]
    public async Task Limite_geral_por_visitante_responde_429_com_Retry_After_e_nao_afeta_outros()
    {
        var heavy = Api.NewIp();
        var codes = new List<int>();
        for (var i = 0; i < 330; i++) codes.Add((int)(await C.Send(HttpMethod.Get, "/api/health", ip: heavy)).StatusCode);
        Assert.Contains(429, codes);
        Assert.DoesNotContain(codes, c => c >= 500);
        var limited = await C.Send(HttpMethod.Get, "/api/health", ip: heavy);
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
        Assert.True(limited.Headers.Contains("Retry-After"));
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, "/api/health", ip: Api.NewIp())).StatusCode);
    }

    [Fact]
    public async Task Cabecalhos_de_proxy_forjados_nao_driblam_o_limite_de_login()
    {
        var ip = Api.NewIp();
        var codes = new List<int>();
        for (var i = 0; i < 16; i++)
        {
            var req = Api.Req(HttpMethod.Post, "/api/auth/login", new { email = "x@exemplo.com", password = "errada-errada" }, ip: ip);
            req.Headers.Add("X-Forwarded-For", $"203.0.113.{i}");
            req.Headers.Add("X-Real-IP", $"198.51.100.{i}");
            req.Headers.Add("True-Client-IP", $"192.0.2.{i}");
            req.Headers.Add("Forwarded", $"for=203.0.113.{i}");
            codes.Add((int)(await C.SendAsync(req)).StatusCode);
        }
        Assert.Contains(429, codes);
    }

    [Fact]
    public async Task Conta_pode_ser_bloqueada_por_terceiros_informativo()
    {
        var victim = await NewUser();
        for (var i = 0; i < 9; i++) await C.Send(HttpMethod.Post, "/api/auth/login", new { email = victim.Email, password = "chute-" + i }); // IP diferente a cada chamada
        var real = await C.Send(HttpMethod.Post, "/api/auth/login", new { email = victim.Email, password = victim.Password });
        _out.WriteLine($"depois de 9 chutes vindos de IPs diferentes, o login com a senha CERTA respondeu {(int)real.StatusCode} ({await real.Content.ReadAsStringAsync()})");
        Assert.True(true);
    }
}
