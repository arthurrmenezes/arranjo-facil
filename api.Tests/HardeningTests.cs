using System.Net;
using System.Text.Json;
using ArranjoFacil.API.Services;
using ArranjoFacil.API.Tests.Infrastructure;
using ArranjoFacil.API.Tests.Storm;

namespace ArranjoFacil.API.Tests;

/// <summary>Testes de regressão das correções do teste de estresse (S17, S18, S19, S22, S24, B12, B13).</summary>
[Collection("api")]
public class HardeningTests : StormBase
{
    public HardeningTests(ApiFactory f) : base(f) { }

    // ───────── S17: limite de e-mails por destinatário ─────────

    [Theory]
    [InlineData("Pessoa@Exemplo.com", "pessoa@exemplo.com")]
    [InlineData("pessoa+promo@exemplo.com", "pessoa@exemplo.com")]
    [InlineData("t.u.t.s@gmail.com", "tuts@gmail.com")]
    [InlineData("TUTS+a.b@Gmail.com", "tuts@gmail.com")]
    [InlineData("t.uts@googlemail.com", "tuts@gmail.com")]
    [InlineData("nome.sobrenome@hotmail.com", "nome.sobrenome@hotmail.com")] // fora do Gmail os pontos contam
    [InlineData("  espacos@exemplo.com  ", "espacos@exemplo.com")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void Endereco_que_cai_na_mesma_caixa_vira_a_mesma_chave(string? entrada, string esperado) =>
        Assert.Equal(esperado, EmailThrottle.Canonical(entrada));

    [Fact]
    public void Limite_por_hora_e_por_dia_vale_e_enderecos_diferentes_nao_se_afetam()
    {
        var t = new EmailThrottle(new Microsoft.Extensions.Configuration.ConfigurationBuilder().Build());
        var enviados = Enumerable.Range(0, 20).Count(_ => t.TryAcquire("alvo@exemplo.com"));
        Assert.Equal(5, enviados); // 5 por hora
        Assert.True(t.TryAcquire("outro@exemplo.com"));
        Assert.False(t.TryAcquire("")); // sem endereço, nada a enviar
    }

    [Fact]
    public async Task Varias_contas_com_apelidos_do_mesmo_gmail_nao_enchem_a_caixa_da_vitima()
    {
        var alvo = $"vitima{Tag()}";
        for (var i = 0; i < 12; i++)
        {
            // "+i" e pontos caem na mesma caixa de entrada: cada cadastro mandaria um e-mail de confirmação para a vítima
            var email = i % 2 == 0 ? $"{alvo}+{i}@gmail.com" : $"{alvo[..4]}.{alvo[4..]}+{i}@gmail.com";
            await C.Send(HttpMethod.Post, "/api/auth/register",
                new { username = $"apelido_{Tag()}", email, name = "Bomba", password = "violao-afinado-2026", acceptTerms = true });
        }
        var total = F.Emails.Messages.Count(m => EmailThrottle.Canonical(m.To) == $"{alvo}@gmail.com");
        Assert.True(total <= 5, $"{total} e-mails chegaram à mesma caixa de entrada");
    }

    [Fact]
    public async Task Pedidos_legitimos_normais_continuam_funcionando()
    {
        var u = await NewUser(); // cadastro: 1 e-mail
        for (var i = 0; i < 2; i++)
            Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Post, "/api/auth/forgot-password", new { email = u.Email })).StatusCode);
        Assert.Equal(2, F.Emails.Messages.Count(m => m.To.Equals(u.Email, StringComparison.OrdinalIgnoreCase) && m.Subject.Contains("Redefinição")));
    }

    [Fact]
    public async Task Troca_de_email_tem_limite_proprio_por_conta_com_mensagem_clara()
    {
        var u = await NewUser();
        var codes = new List<HttpStatusCode>();
        for (var i = 0; i < 5; i++)
            codes.Add((await C.Send(HttpMethod.Post, "/api/auth/change-email", new { newEmail = $"novo.{Tag()}@exemplo.com", password = u.Password }, u.Access, u.Ip)).StatusCode);
        Assert.Equal(3, codes.Count(c => c == HttpStatusCode.OK));
        Assert.Equal(2, codes.Count(c => c == HttpStatusCode.TooManyRequests));
    }

    // ───────── S18: limite diário não some ao apagar ─────────

    [Fact]
    public async Task Cifra_apagada_continua_contando_para_o_limite_do_dia_e_a_mensagem_aparece()
    {
        var u = await NewUser(); // conta nova: 5 por dia
        for (var i = 0; i < 5; i++)
        {
            var id = await NewMusic(u);
            (await C.Send(HttpMethod.Delete, $"/api/musics/{id}", token: u.Access)).EnsureSuccessStatusCode();
        }
        var sexta = await C.Send(HttpMethod.Post, "/api/musics",
            new { title = "x", artist = "y", content = "C\nz", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" }, u.Access);
        Assert.Equal(HttpStatusCode.TooManyRequests, sexta.StatusCode);
        Assert.Contains("Limite de 5 cifras por dia", await sexta.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Admin_nao_tem_limite_diario()
    {
        var admin = await NewAdmin();
        for (var i = 0; i < 8; i++) await NewMusic(admin);
    }

    [Fact]
    public async Task Registros_antigos_de_criacao_sao_esquecidos_depois_de_um_dia()
    {
        var u = await NewUser();
        for (var i = 0; i < 5; i++) await NewMusic(u);
        // simula que as criações foram feitas há 2 dias: voltam a ter espaço
        F.WithDb(db =>
        {
            foreach (var e in db.UsageEvents.Where(e => e.UserId == u.Id)) e.CreatedAt = DateTime.UtcNow.AddDays(-2);
            foreach (var m in db.Musics.Where(m => m.AuthorId == u.Id)) m.CreatedAt = DateTime.UtcNow.AddDays(-2);
            db.Users.Single(x => x.Id == u.Id).CreatedAt = DateTime.UtcNow.AddDays(-2);
            db.SaveChanges();
            return 0;
        });
        await NewMusic(u);
    }

    // ───────── S19: bloqueio por tentativas ─────────

    [Fact]
    public async Task Senha_certa_zera_as_falhas_e_o_bloqueio_expira()
    {
        var u = await NewUser();
        for (var i = 0; i < 5; i++) await C.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = "errada-" + i });
        await Api.Login(C, u.Email, u.Password); // entra e zera
        for (var i = 0; i < 5; i++) await C.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = "errada-" + i });
        await Api.Login(C, u.Email, u.Password); // 5 + 5 falhas separadas por um acerto não bloqueiam

        for (var i = 0; i < 9; i++) await C.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = "errada-" + i });
        Assert.Equal(HttpStatusCode.Unauthorized, (await C.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = u.Password })).StatusCode);

        // passados os 10 minutos do bloqueio, volta a funcionar
        F.WithDb(db => { db.Users.Single(x => x.Id == u.Id).LockoutEnd = DateTimeOffset.UtcNow.AddMinutes(-1); db.SaveChanges(); return 0; });
        await Api.Login(C, u.Email, u.Password);
    }

    [Fact]
    public async Task Conta_banida_so_mostra_o_motivo_para_quem_sabe_a_senha()
    {
        var admin = await NewAdmin();
        var victim = await NewUser();
        (await C.Send(HttpMethod.Post, $"/api/admin/users/{victim.Id}/block",
            new { blocked = true, days = 3, reason = "Motivo-secreto-" + Tag(), notifyByEmail = false }, admin.Access)).EnsureSuccessStatusCode();

        var wrong = await C.Send(HttpMethod.Post, "/api/auth/login", new { email = victim.Email, password = "chute-qualquer-1" });
        Assert.Equal("E-mail ou senha incorretos.", await wrong.Content.ReadAsStringAsync()); // quem só sabe o e-mail não vê o motivo

        var right = await C.Send(HttpMethod.Post, "/api/auth/login", new { email = victim.Email, password = victim.Password });
        Assert.Equal(HttpStatusCode.Unauthorized, right.StatusCode);
        Assert.Contains("suspensa", await right.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Perfil_de_conta_bloqueada_por_tentativas_continua_na_busca()
    {
        var u = await NewUser();
        for (var i = 0; i < 9; i++) await C.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = "chute-" + i });
        var found = await Json(await C.Send(HttpMethod.Get, $"/api/search?q={u.Username}"));
        Assert.Contains(found.GetProperty("users").EnumerateArray(), x => x.GetProperty("id").GetString() == u.Id);
    }

    [Fact]
    public async Task Troca_de_senha_logado_tambem_bloqueia_chutes_da_senha_atual()
    {
        var u = await NewUser();
        for (var i = 0; i < 9; i++)
            await C.Send(HttpMethod.Post, "/api/auth/change-password", new { currentPassword = "chute-" + i, newPassword = "nova-senha-forte-2026" }, u.Access, Api.NewIp());
        var res = await C.Send(HttpMethod.Post, "/api/auth/change-password", new { currentPassword = u.Password, newPassword = "nova-senha-forte-2026" }, u.Access, Api.NewIp());
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("Muitas tentativas", await res.Content.ReadAsStringAsync());
    }

    // ───────── B12: caractere nulo e paginação ─────────

    [Theory]
    [InlineData("/api/search?q=%00")]
    [InlineData("/api/search?q=a%00b")]
    [InlineData("/api/musics?search=%00")]
    [InlineData("/api/musics?category=%00")]
    [InlineData("/api/musics?authorId=%00")]
    [InlineData("/api/playlists?search=%00")]
    public async Task Caractere_nulo_na_url_e_recusado_com_400(string url) =>
        Assert.Equal(HttpStatusCode.BadRequest, (await C.Send(HttpMethod.Get, url)).StatusCode);

    [Fact]
    public async Task Caractere_nulo_no_corpo_e_recusado_com_400_em_qualquer_rota()
    {
        var u = await NewUser();
        var song = await NewMusic(u);
        var pl = await NewPlaylist(u);
        var attempts = new (HttpMethod m, string url, object body, string? token)[]
        {
            (HttpMethod.Post, "/api/auth/login", new { email = "a\0b@x.com", password = "x" }, null),
            (HttpMethod.Post, "/api/auth/register", new { username = "nulo_" + Tag(), email = $"n.{Tag()}@exemplo.com", name = "Nulo\0Nome", password = "violao-afinado-2026", acceptTerms = true }, null),
            (HttpMethod.Post, "/api/auth/forgot-password", new { email = "a\0@x.com" }, null),
            (HttpMethod.Post, "/api/musics", new { title = "T\0", artist = "A", content = "C", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" }, u.Access),
            (HttpMethod.Put, $"/api/musics/{song}", new { title = "T", artist = "A", content = "C\0x", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public", tags = new[] { "ok" } }, u.Access),
            (HttpMethod.Put, $"/api/musics/{song}", new { title = "T", artist = "A", content = "Cx", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public", tags = new[] { "t\0g" } }, u.Access),
            (HttpMethod.Post, "/api/playlists", new { title = "P\0", visibility = "public" }, u.Access),
            (HttpMethod.Put, $"/api/playlists/{pl}", new { title = "P", description = "d\0", visibility = "public" }, u.Access),
            (HttpMethod.Put, $"/api/users/{u.Id}", new { name = "N\0", bio = "b" }, u.Access),
            (HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = song.ToString(), reason = "spam", details = "d\0" }, u.Access),
        };
        foreach (var (m, url, body, token) in attempts)
            Assert.True((await C.Send(m, url, body, token)).StatusCode == HttpStatusCode.BadRequest, $"{m} {url} com caractere nulo não devolveu 400");

        // texto normal continua funcionando
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, "/api/search?q=normal")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/musics/{song}")).StatusCode);
    }

    [Theory]
    [InlineData(int.MaxValue, 200)]
    [InlineData(int.MaxValue, int.MaxValue)]
    [InlineData(-5, 10)]
    [InlineData(0, 10)]
    public void Pular_linhas_nunca_estoura_nem_fica_negativo(int page, int limit) =>
        Assert.InRange(Paging.Skip(page, Math.Min(limit, 200)), 0, 100_000 * 200);

    [Fact]
    public async Task Pagina_gigante_responde_lista_vazia_em_todas_as_listagens()
    {
        var admin = await NewAdmin();
        var u = await NewUser();
        foreach (var (url, token) in new (string, string?)[]
        {
            ("/api/musics?page=2147483647&limit=200", null), ("/api/musics?page=100001&limit=200", null),
            ($"/api/users/{u.Id}/followers?page=2147483647&limit=2147483647", null), ($"/api/users/{u.Id}/following?page=-9&limit=-9", null),
            ("/api/admin/users?page=2147483647&limit=100", admin.Access), ("/api/admin/musics?page=2147483647", admin.Access),
            ("/api/admin/playlists?page=2147483647", admin.Access), ("/api/admin/reports?page=2147483647", admin.Access), ("/api/admin/logs?page=2147483647", admin.Access),
        })
        {
            var res = await C.Send(HttpMethod.Get, url, token: token);
            Assert.True(res.StatusCode == HttpStatusCode.OK, $"{url} -> {(int)res.StatusCode}");
        }
        var list = await Json(await C.Send(HttpMethod.Get, "/api/musics?page=2147483647&limit=200"));
        Assert.Equal(0, list.GetArrayLength());
    }

    // ───────── B13: ações repetidas e ordenação ─────────

    [Fact]
    public async Task Favoritar_e_seguir_em_sequencia_rapida_nunca_da_erro_e_o_contador_confere()
    {
        var owner = await NewUser();
        var fans = new List<TestUser>();
        for (var i = 0; i < 4; i++) fans.Add(await NewUser());
        var song = await NewMusic(owner);
        var pl = await NewPlaylist(owner);
        foreach (var fan in fans)
        {
            (await C.Send(HttpMethod.Post, $"/api/musics/{song}/favorite", token: fan.Access)).EnsureSuccessStatusCode();
            (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/favorite", token: fan.Access)).EnsureSuccessStatusCode();
        }
        var first = await Json(await C.Send(HttpMethod.Post, $"/api/musics/{song}/favorite", token: fans[0].Access)); // desfaz o primeiro
        Assert.False(first.GetProperty("isFavorited").GetBoolean());
        Assert.Equal(3, first.GetProperty("favoritesCount").GetInt32());
        Assert.Equal(3, (await Json(await C.Send(HttpMethod.Get, $"/api/musics/{song}"))).GetProperty("favorites").GetInt32());
        Assert.Equal(4, (await Json(await C.Send(HttpMethod.Get, $"/api/playlists/{pl}"))).GetProperty("favorites").GetInt32());
    }

    [Fact]
    public async Task Cadastro_com_username_repetido_responde_400_sem_erro()
    {
        var t = Tag();
        var body = new { username = "repetido_" + t, email = $"r1.{t}@exemplo.com", name = "Um", password = "violao-afinado-2026", acceptTerms = true };
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Post, "/api/auth/register", body)).StatusCode);
        var second = await C.Send(HttpMethod.Post, "/api/auth/register", body with { email = $"r2.{t}@exemplo.com" });
        Assert.Equal(HttpStatusCode.BadRequest, second.StatusCode);
    }

    // ───────── S22: excluir pelo painel apaga fotos (o teste da tempestade cobre; aqui, a foto de quem NÃO é excluído fica) ─────────

    [Fact]
    public async Task Excluir_uma_conta_pelo_painel_nao_apaga_as_fotos_de_outra_pessoa()
    {
        var admin = await NewAdmin();
        var victim = await NewUser();
        var other = await NewUser();

        async Task<string> Upload(TestUser u)
        {
            var req = Api.Req(HttpMethod.Post, "/api/images", token: u.Access);
            var png = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, (byte)'I', (byte)'H', (byte)'D', (byte)'R', 0, 0, 0, 128, 0, 0, 0, 128, 8, 6, 0, 0, 0 }.Concat(new byte[64]).ToArray();
            req.Content = new MultipartFormDataContent { { new ByteArrayContent(png), "file", "foto.png" }, { new StringContent("avatar"), "kind" } };
            var res = await C.SendAsync(req);
            res.EnsureSuccessStatusCode();
            return (await Json(res)).GetProperty("url").GetString()!;
        }

        var victimPhoto = await Upload(victim);
        var otherPhoto = await Upload(other);
        (await C.Send(HttpMethod.Delete, $"/api/admin/users/{victim.Id}", token: admin.Access)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Get, victimPhoto)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, otherPhoto)).StatusCode);
    }

    // ───────── S24: CORS e configuração ─────────

    [Theory]
    [InlineData("http://localhost:5173")]
    [InlineData("http://localhost:3000")]
    [InlineData("https://arranjo-facil.com")]
    public async Task Cors_de_producao_nao_aceita_localhost_nem_dominio_que_nao_e_do_projeto(string origin)
    {
        var pre = new HttpRequestMessage(HttpMethod.Options, "/api/musics");
        pre.Headers.Add("Origin", origin);
        pre.Headers.Add("Access-Control-Request-Method", "POST");
        pre.Headers.Add("CF-Connecting-IP", Api.NewIp());
        var res = await C.SendAsync(pre);
        Assert.False(res.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public void Configuracao_publicada_so_libera_o_site_oficial()
    {
        // appsettings.json é o que vai para o Render (sem variável AllowedOrigins, vale o que está aqui)
        var path = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../api/appsettings.json"));
        var origins = JsonDocument.Parse(File.ReadAllText(path)).RootElement.GetProperty("AllowedOrigins").EnumerateArray().Select(x => x.GetString()).ToList();
        Assert.Equal(new[] { "https://arranjo-facil.vercel.app" }, origins);
    }
}
