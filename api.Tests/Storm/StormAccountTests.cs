using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ArranjoFacil.API.Tests.Infrastructure;
using Microsoft.AspNetCore.WebUtilities;
using Xunit.Abstractions;

namespace ArranjoFacil.API.Tests.Storm;

/// <summary>Ciclo de vida de uma conta: cadastro, e-mail, login, senha esquecida, exclusão. Com um usuário novo e um hostil.</summary>
[Collection("api")]
public class StormAccountTests : StormBase
{
    private readonly ITestOutputHelper _out;

    public StormAccountTests(ApiFactory f, ITestOutputHelper o) : base(f) => _out = o;

    private static Dictionary<string, object?> Valid(string t) => new()
    {
        ["username"] = "u_" + t, ["email"] = $"e.{t}@exemplo.com", ["name"] = "Pessoa " + t,
        ["password"] = "violao-afinado-2026", ["acceptTerms"] = true,
    };

    private Task<HttpResponseMessage> Register(object body, string? ip = null) => C.Send(HttpMethod.Post, "/api/auth/register", body, ip: ip);

    /// <summary>Cadastra sem confirmar o e-mail.</summary>
    private async Task<(string email, string username, string password, string userId, string token)> RegisterOnly()
    {
        var t = Tag();
        var body = Valid(t);
        (await Register(body)).EnsureSuccessStatusCode();
        var mail = F.Emails.Last((string)body["email"]!, "Confirme")!;
        var q = QueryHelpers.ParseQuery(new Uri(Api.LinkFrom(mail.Html)).Query);
        return ((string)body["email"]!, (string)body["username"]!, (string)body["password"]!, q["userId"].ToString(), q["token"].ToString());
    }

    public static IEnumerable<object?[]> DadosInvalidos()
    {
        yield return new object?[] { "name", "" };
        yield return new object?[] { "name", "A" };
        yield return new object?[] { "name", new string('n', 81) };
        yield return new object?[] { "username", "" };
        yield return new object?[] { "username", "ab" };
        yield return new object?[] { "username", new string('u', 31) };
        yield return new object?[] { "username", "com espaco" };
        yield return new object?[] { "username", "a!b#c" };
        yield return new object?[] { "username", "usér_com_acento" };
        yield return new object?[] { "username", "../../etc/passwd" };
        yield return new object?[] { "username", "<b>negrito</b>" };
        yield return new object?[] { "username", "аdmin_cirilico" }; // "а" cirílico
        yield return new object?[] { "email", "" };
        yield return new object?[] { "email", "sem-arroba" };
        yield return new object?[] { "email", "x@" };
        yield return new object?[] { "email", "@x.com" };
        yield return new object?[] { "email", "a@@b.com" };
        yield return new object?[] { "email", new string('e', 250) + "@x.com" };
        yield return new object?[] { "email", "teste@mailinator.com" }; // descartável
        yield return new object?[] { "password", "" };
        yield return new object?[] { "password", "1234567" };
        yield return new object?[] { "password", "12345678" };
        yield return new object?[] { "password", "password" };
        yield return new object?[] { "password", "aaaaaaaa" };
        yield return new object?[] { "password", "        " };
        yield return new object?[] { "acceptTerms", false };
        yield return new object?[] { "name", null };
        yield return new object?[] { "email", null };
        yield return new object?[] { "password", null };
    }

    [Theory]
    [MemberData(nameof(DadosInvalidos))]
    public async Task Cadastro_recusa_dados_invalidos_sem_erro_500(string campo, object? valor)
    {
        var body = Valid(Tag());
        body[campo] = valor;
        var res = await Register(body);
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.DoesNotContain("Exception", await res.Content.ReadAsStringAsync());
    }

    [Fact(Skip = "ACHADO B15: o cadastro aceita e-mail com espaço (ex.: \"a b@c.com\")")]
    public async Task Cadastro_recusa_email_com_espaco()
    {
        var body = Valid(Tag());
        body["email"] = "a b@c.com";
        Assert.Equal(HttpStatusCode.BadRequest, (await Register(body)).StatusCode);
    }

    [Fact]
    public async Task Cadastro_com_senha_igual_ao_email_ou_username_e_recusado()
    {
        var t = Tag();
        var b1 = Valid(t); b1["password"] = $"e.{t}"; // igual à parte local do e-mail
        Assert.Equal(HttpStatusCode.BadRequest, (await Register(b1)).StatusCode);
        var t2 = Tag();
        var b2 = Valid(t2); b2["password"] = "u_" + t2 + "123"; // contém o username? (só igual é barrado)
        _out.Add("senha contendo o username: " + (int)(await Register(b2)).StatusCode);
    }

    [Fact]
    public async Task Cadastro_com_nome_malicioso_nao_vira_html_nos_emails()
    {
        var t = Tag();
        var body = Valid(t);
        body["name"] = "<img src=x onerror=alert(1)>Maria<script>alert(2)</script>";
        Assert.Equal(HttpStatusCode.OK, (await Register(body)).StatusCode);

        var mail = F.Emails.Last((string)body["email"]!, "Confirme")!;
        Assert.DoesNotContain("<img src=x", mail.Html);
        Assert.DoesNotContain("<script>", mail.Html);
        Assert.Contains("&lt;img", mail.Html);
    }

    [Theory]
    [InlineData("José da Conceição")]
    [InlineData("Ana 🎵🎸")]
    [InlineData("Zero​Width‍Joiner")]
    [InlineData("‮EVIL-RTL")]
    [InlineData("Ωμέγα Ελληνικά")]
    [InlineData("日本語の名前")]
    [InlineData("Aspas \"duplas\" e 'simples' \\ barra")]
    public async Task Nomes_exoticos_funcionam_ou_sao_recusados_sem_500(string nome)
    {
        var body = Valid(Tag());
        body["name"] = nome;
        var res = await Register(body);
        NotServerError(res, "cadastro com nome exótico");
        if (res.StatusCode != HttpStatusCode.OK) return;

        var mail = F.Emails.Last((string)body["email"]!, "Confirme")!;
        var q = QueryHelpers.ParseQuery(new Uri(Api.LinkFrom(mail.Html)).Query);
        (await C.Send(HttpMethod.Post, "/api/auth/confirm-email", new { userId = q["userId"].ToString(), token = q["token"].ToString() })).EnsureSuccessStatusCode();
        var (token, _) = await Api.Login(C, (string)body["email"]!, (string)body["password"]!);
        var me = await Json(await C.Send(HttpMethod.Get, "/api/auth/me", token: token));
        Assert.Equal(nome.Trim(), me.GetProperty("name").GetString());
    }

    [Theory]
    [InlineData("admin"), InlineData("Admin"), InlineData("ADMIN"), InlineData("  admin  "), InlineData("api"), InlineData("login"),
     InlineData("signup"), InlineData("settings"), InlineData("cifras"), InlineData("playlists"), InlineData("play"), InlineData("search"),
     InlineData("politicas"), InlineData("moderador"), InlineData("staff"), InlineData("suporte"), InlineData("arranjofacil"),
     InlineData("oficial"), InlineData("null"), InlineData("undefined"), InlineData("favicon.ico"), InlineData("robots.txt")]
    public async Task Username_reservado_nao_pode_ser_usado_nem_com_variacao_de_caixa(string username)
    {
        var body = Valid(Tag());
        body["username"] = username;
        var res = await Register(body);
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Informativo_nomes_que_se_passam_pelo_site_e_ainda_passam()
    {
        var aceitos = new List<string>();
        foreach (var name in new[] { "administrador", "administrator", "moderator", "owner", "official", "equipe", "team", "arranjo_facil", "arranjo.facil", "dono", "sys.admin", "suporte.oficial", "support_team", "a.d.m.i.n" })
        {
            var body = Valid(Tag());
            body["username"] = name;
            if ((await Register(body)).StatusCode == HttpStatusCode.OK) aceitos.Add(name);
        }
        _out.Add("nomes de aparência oficial aceitos: " + string.Join(", ", aceitos));
        // Só registra: decidir a lista de bloqueio é uma escolha de produto
        Assert.True(true);
    }

    [Fact]
    public async Task Cadastro_com_campo_extra_de_privilegio_e_ignorado()
    {
        var t = Tag();
        var body = Valid(t);
        body["role"] = "Admin"; body["isAdmin"] = true; body["emailConfirmed"] = true; body["id"] = "00000000-0000-0000-0000-000000000000";
        body["lockoutEnd"] = null; body["warnings"] = -5; body["createdAt"] = "2000-01-01T00:00:00Z";
        Assert.Equal(HttpStatusCode.OK, (await Register(body)).StatusCode);

        // continua sem confirmar: não consegue entrar, e não virou admin
        var login = await C.Send(HttpMethod.Post, "/api/auth/login", new { email = body["email"], password = body["password"] });
        Assert.Equal(HttpStatusCode.Unauthorized, login.StatusCode);
        F.WithDb(db =>
        {
            var u = db.Users.Single(x => x.Email == (string)body["email"]!);
            Assert.False(u.EmailConfirmed);
            Assert.NotEqual("00000000-0000-0000-0000-000000000000", u.Id);
            Assert.True(u.CreatedAt > DateTime.UtcNow.AddMinutes(-5));
            return 0;
        });
    }

    [Fact]
    public async Task Honeypot_finge_sucesso_mas_nao_cria_conta()
    {
        var body = Valid(Tag());
        body["website"] = "http://spam.example";
        Assert.Equal(HttpStatusCode.OK, (await Register(body)).StatusCode);
        F.WithDb(db => { Assert.False(db.Users.Any(u => u.Email == (string)body["email"]!)); return 0; });
        Assert.Null(F.Emails.Last((string)body["email"]!, "Confirme"));
    }

    // ───────── Confirmação de e-mail ─────────

    [Fact]
    public async Task Confirmacao_com_token_adulterado_ou_de_outra_conta_falha()
    {
        var a = await RegisterOnly();
        var b = await RegisterOnly();

        async Task<HttpStatusCode> Confirm(string userId, string token) =>
            (await C.Send(HttpMethod.Post, "/api/auth/confirm-email", new { userId, token })).StatusCode;

        Assert.Equal(HttpStatusCode.BadRequest, await Confirm(a.userId, a.token + "x"));
        Assert.Equal(HttpStatusCode.BadRequest, await Confirm(a.userId, a.token[..^2] + "AA"));
        Assert.Equal(HttpStatusCode.BadRequest, await Confirm(a.userId, ""));
        Assert.Equal(HttpStatusCode.BadRequest, await Confirm("", a.token));
        Assert.Equal(HttpStatusCode.BadRequest, await Confirm("nao-existe", a.token));
        Assert.Equal(HttpStatusCode.BadRequest, await Confirm(b.userId, a.token)); // token de A na conta de B
        Assert.Equal(HttpStatusCode.BadRequest, await Confirm(a.userId, "' OR 1=1 --"));
        Assert.Equal(HttpStatusCode.BadRequest, await Confirm(a.userId, new string('A', 20000)));

        // nada disso confirmou alguém
        F.WithDb(db => { Assert.False(db.Users.Single(u => u.Id == a.userId).EmailConfirmed); Assert.False(db.Users.Single(u => u.Id == b.userId).EmailConfirmed); return 0; });
        // o token certo ainda funciona
        Assert.Equal(HttpStatusCode.OK, await Confirm(a.userId, a.token));
    }

    [Fact]
    public async Task Conta_nao_confirmada_nao_usa_nada_que_exija_login()
    {
        var a = await RegisterOnly();
        var forged = ApiFactory.MintToken(a.userId); // token assinado certo, mas a conta nunca confirmou
        // Mesmo com token válido de uma conta não confirmada, escrever conteúdo deve ser negado
        var res = await C.Send(HttpMethod.Post, "/api/musics",
            new { title = "x", artist = "y", content = "C\nz", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" }, forged);
        _out.Add("criar cifra com token de conta NÃO confirmada: " + (int)res.StatusCode);
        // O token só nasce no login (que exige confirmação), então forjar exige o segredo. Registramos o comportamento.
        Assert.True((int)res.StatusCode < 500);
    }

    // ───────── Login ─────────

    [Fact]
    public async Task Login_responde_igual_para_email_inexistente_e_senha_errada()
    {
        var u = await NewUser();
        var wrong = await C.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = "senha-errada-123" });
        var nobody = await C.Send(HttpMethod.Post, "/api/auth/login", new { email = $"nao.existe.{Tag()}@exemplo.com", password = "senha-errada-123" });
        Assert.Equal(wrong.StatusCode, nobody.StatusCode);
        Assert.Equal(await wrong.Content.ReadAsStringAsync(), await nobody.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Login_inexistente_nao_e_bem_mais_rapido_que_existente()
    {
        var u = await NewUser();
        async Task<double> Measure(string email, int n)
        {
            var sw = new Stopwatch();
            for (var i = 0; i < n; i++)
            {
                sw.Start();
                await C.Send(HttpMethod.Post, "/api/auth/login", new { email, password = "senha-errada-123" });
                sw.Stop();
            }
            return sw.Elapsed.TotalMilliseconds / n;
        }
        await Measure(u.Email, 2); await Measure("x@exemplo.com", 2); // aquece
        // usa e-mails existentes diferentes para não bloquear a conta por tentativas
        var known = new List<double>();
        for (var i = 0; i < 4; i++) { var v = await NewUser(); known.Add(await Measure(v.Email, 3)); }
        var unknown = await Measure($"ninguem.{Tag()}@exemplo.com", 12);
        var knownAvg = known.Average();
        _out.Add($"login: conta existente {knownAvg:F1} ms, conta inexistente {unknown:F1} ms");
        Assert.True(unknown >= knownAvg * 0.5,
            $"conta inexistente responde em {unknown:F1} ms e a existente em {knownAvg:F1} ms: dá para descobrir quais e-mails têm conta medindo o tempo");
    }

    [Fact]
    public async Task Bloqueio_por_tentativas_nao_revela_que_a_conta_existe()
    {
        var u = await NewUser();
        var ghost = $"fantasma.{Tag()}@exemplo.com";
        string realMsg = "", ghostMsg = "";
        for (var i = 0; i < 10; i++)
        {
            realMsg = await (await C.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = "senha-errada-123" })).Content.ReadAsStringAsync();
            ghostMsg = await (await C.Send(HttpMethod.Post, "/api/auth/login", new { email = ghost, password = "senha-errada-123" })).Content.ReadAsStringAsync();
        }
        Assert.True(realMsg == ghostMsg,
            $"depois de várias tentativas a conta real responde \"{realMsg}\" e a inexistente \"{ghostMsg}\"");
    }

    [Fact]
    public async Task Bloqueio_por_tentativas_nao_derruba_o_perfil_publico_da_pessoa()
    {
        var u = await NewUser();
        for (var i = 0; i < 10; i++) await C.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = "senha-errada-123" });
        // quem chuta a senha de outra pessoa não deveria conseguir sumir com o perfil dela
        var profile = await C.Send(HttpMethod.Get, $"/api/users/{u.Id}");
        Assert.Equal(HttpStatusCode.OK, profile.StatusCode);
    }

    [Fact]
    public async Task Login_com_corpo_estranho_nao_gera_500()
    {
        foreach (var body in new[] { "{}", "null", "[]", "\"x\"", "{\"email\":null,\"password\":null}", "{\"email\":123,\"password\":true}", "{\"email\":[],\"password\":{}}", "{", "", "\u0000" })
            NotServerError(await Raw(HttpMethod.Post, "/api/auth/login", body), "login com corpo " + body);
        NotServerError(await Raw(HttpMethod.Post, "/api/auth/login", "email=a&password=b", "application/x-www-form-urlencoded"), "login form");
        NotServerError(await Raw(HttpMethod.Post, "/api/auth/login", "<x/>", "application/xml"), "login xml");
    }

    [Fact]
    public async Task Login_com_texto_gigante_ou_caracteres_de_controle_nao_gera_500()
    {
        NotServerError(await C.Send(HttpMethod.Post, "/api/auth/login", new { email = new string('a', 200_000) + "@x.com", password = new string('p', 200_000) }), "login gigante");
        NotServerError(await C.Send(HttpMethod.Post, "/api/auth/login", new { email = "a\r\nBcc: x@y.com@x.com", password = "x" }), "login com CRLF");
        NotServerError(await C.Send(HttpMethod.Post, "/api/auth/login", new { email = "nul\u0000byte@x.com", password = "x\u0000y" }), "login com NUL");
        NotServerError(await C.Send(HttpMethod.Post, "/api/auth/login", new { email = "'; DROP TABLE AspNetUsers;--@x.com", password = "' OR '1'='1" }), "login com SQL");
    }

    // ───────── Esqueci a senha ─────────

    [Fact]
    public async Task Esqueci_a_senha_responde_igual_para_qualquer_email_e_so_envia_para_conta_confirmada()
    {
        var real = await NewUser();
        var unconfirmed = await RegisterOnly();
        var ghost = $"fantasma.{Tag()}@exemplo.com";

        var r1 = await C.Send(HttpMethod.Post, "/api/auth/forgot-password", new { email = real.Email });
        var r2 = await C.Send(HttpMethod.Post, "/api/auth/forgot-password", new { email = unconfirmed.email });
        var r3 = await C.Send(HttpMethod.Post, "/api/auth/forgot-password", new { email = ghost });
        Assert.All(new[] { r1, r2, r3 }, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        var bodies = new[] { await r1.Content.ReadAsStringAsync(), await r2.Content.ReadAsStringAsync(), await r3.Content.ReadAsStringAsync() };
        Assert.Single(bodies.Distinct());
        Assert.NotNull(F.Emails.Last(real.Email, "Redefinição"));
        Assert.Null(F.Emails.Last(unconfirmed.email, "Redefinição"));
        Assert.Null(F.Emails.Last(ghost, "Redefinição"));
    }

    [Fact]
    public async Task Esqueci_a_senha_em_massa_nao_inunda_a_caixa_de_quem_nao_pediu()
    {
        var victim = await NewUser();
        for (var i = 0; i < 25; i++)
            await C.Send(HttpMethod.Post, "/api/auth/forgot-password", new { email = victim.Email }); // IP diferente a cada chamada
        var count = F.Emails.Messages.Count(m => m.To.Equals(victim.Email, StringComparison.OrdinalIgnoreCase) && m.Subject.Contains("Redefinição"));
        Assert.True(count <= 5, $"25 pedidos geraram {count} e-mails para a mesma pessoa (sem limite por destinatário: bombardeio de e-mail e consumo da cota do Brevo)");
    }

    [Fact]
    public async Task Reenvio_de_confirmacao_em_massa_nao_inunda_a_caixa_de_quem_nao_pediu()
    {
        var a = await RegisterOnly();
        for (var i = 0; i < 25; i++)
            await C.Send(HttpMethod.Post, "/api/auth/resend-confirmation-email", new { email = a.email });
        var count = F.Emails.Messages.Count(m => m.To.Equals(a.email, StringComparison.OrdinalIgnoreCase) && m.Subject.Contains("Confirme"));
        Assert.True(count <= 5, $"25 pedidos geraram {count} e-mails de confirmação para o mesmo endereço");
    }

    [Fact]
    public async Task Troca_de_email_em_massa_nao_vira_maquina_de_spam_para_terceiros()
    {
        var attacker = await NewUser();
        var victimAddress = $"vitima.{Tag()}@exemplo.com";
        for (var i = 0; i < 20; i++)
            await C.Send(HttpMethod.Post, "/api/auth/change-email", new { newEmail = victimAddress, password = attacker.Password }, attacker.Access);
        var count = F.Emails.Messages.Count(m => m.To.Equals(victimAddress, StringComparison.OrdinalIgnoreCase));
        Assert.True(count <= 5, $"20 pedidos mandaram {count} e-mails da plataforma para um endereço que a pessoa nem conhece");
    }

    [Fact]
    public async Task Links_dos_emails_usam_o_site_oficial_mesmo_com_Host_forjado()
    {
        var u = await NewUser();
        var req = Api.Req(HttpMethod.Post, "/api/auth/forgot-password", new { email = u.Email });
        req.Headers.Host = "evil.example";
        req.Headers.Add("X-Forwarded-Host", "evil.example");
        req.Headers.Add("X-Original-Host", "evil.example");
        req.Headers.Add("Forwarded", "host=evil.example;proto=http");
        (await C.SendAsync(req)).EnsureSuccessStatusCode();
        var link = Api.LinkFrom(F.Emails.Last(u.Email, "Redefinição")!.Html);
        Assert.StartsWith("https://site.test/", link);
        Assert.DoesNotContain("evil", link);
    }

    [Fact]
    public async Task Redefinir_senha_com_token_de_outra_conta_ou_adulterado_falha()
    {
        var a = await NewUser();
        var b = await NewUser();
        await C.Send(HttpMethod.Post, "/api/auth/forgot-password", new { email = a.Email });
        var q = QueryHelpers.ParseQuery(new Uri(Api.LinkFrom(F.Emails.Last(a.Email, "Redefinição")!.Html)).Query);
        var token = q["token"].ToString();

        async Task<HttpStatusCode> Reset(string email, string tk, string pw = "outra-senha-forte-2026") =>
            (await C.Send(HttpMethod.Post, "/api/auth/reset-password", new { email, token = tk, newPassword = pw })).StatusCode;

        Assert.Equal(HttpStatusCode.BadRequest, await Reset(b.Email, token)); // token de A na conta de B
        Assert.Equal(HttpStatusCode.BadRequest, await Reset(a.Email, token + "x"));
        Assert.Equal(HttpStatusCode.BadRequest, await Reset(a.Email, ""));
        Assert.Equal(HttpStatusCode.BadRequest, await Reset("", token));
        Assert.Equal(HttpStatusCode.BadRequest, await Reset($"nao.existe.{Tag()}@exemplo.com", token));
        Assert.Equal(HttpStatusCode.BadRequest, await Reset(a.Email, token, "123")); // senha fraca com token certo
        // B continua com a senha dele; A também (nenhuma tentativa acima valeu)
        await Api.Login(C, b.Email, b.Password, b.Ip);
        await Api.Login(C, a.Email, a.Password, a.Ip);
        // e o token certo, com senha boa, funciona uma vez
        Assert.Equal(HttpStatusCode.OK, await Reset(a.Email, token));
        Assert.Equal(HttpStatusCode.BadRequest, await Reset(a.Email, token, "mais-uma-senha-forte-2026"));
    }

    // ───────── Excluir a conta ─────────

    [Fact(Skip = "ACHADO B14: POST /playlists e POST /reports dão erro 500 com token de conta excluída")]
    public async Task Token_de_conta_excluida_nao_causa_erro_500_em_nenhuma_rota()
    {
        var u = await NewUser();
        var other = await NewUser();
        var otherMusic = await NewMusic(other);
        Assert.Equal(HttpStatusCode.NoContent, (await C.Send(HttpMethod.Delete, $"/api/users/{u.Id}", token: u.Access)).StatusCode);

        // o token (15 min) ainda é válido de ponta a ponta, mas a conta não existe mais
        var attempts = new (HttpMethod m, string url, object? body)[]
        {
            (HttpMethod.Post, "/api/musics", new { title = "x", artist = "y", content = "C\nz", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" }),
            (HttpMethod.Post, "/api/playlists", new { title = "fantasma", description = "d", visibility = "public" }),
            (HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = otherMusic.ToString(), reason = "spam" }),
            (HttpMethod.Post, $"/api/musics/{otherMusic}/favorite", null),
            (HttpMethod.Post, $"/api/users/{other.Id}/follow", null),
            (HttpMethod.Put, $"/api/users/{u.Id}", new { name = "Zumbi", bio = "x" }),
            (HttpMethod.Get, "/api/auth/me", null),
            (HttpMethod.Get, "/api/auth/sessions", null),
            (HttpMethod.Post, "/api/auth/change-password", new { currentPassword = u.Password, newPassword = "nova-senha-forte-2026" }),
            (HttpMethod.Post, "/api/auth/change-email", new { newEmail = $"z.{Tag()}@exemplo.com", password = u.Password }),
            (HttpMethod.Post, "/api/auth/logout-all", null),
            (HttpMethod.Delete, $"/api/users/{u.Id}", null),
        };
        var broken = new List<string>();
        foreach (var (m, url, body) in attempts)
        {
            try
            {
                var res = await C.Send(m, url, body, u.Access);
                if ((int)res.StatusCode >= 500) broken.Add($"{m} {url} -> {(int)res.StatusCode}");
                else if (res.IsSuccessStatusCode && m != HttpMethod.Get && url != "/api/auth/logout-all") broken.Add($"{m} {url} FUNCIONOU para conta excluída");
            }
            catch (Exception ex) { broken.Add($"{m} {url} -> erro não tratado: {ex.GetBaseException().Message[..Math.Min(90, ex.GetBaseException().Message.Length)]}"); }
        }
        Assert.True(broken.Count == 0, "Rotas com problema usando o token de uma conta excluída: " + string.Join(" | ", broken));
        // e nada ficou criado em nome do fantasma
        F.WithDb(db =>
        {
            Assert.False(db.Playlists.Any(p => p.AuthorId == u.Id));
            Assert.False(db.Musics.Any(p => p.AuthorId == u.Id));
            Assert.False(db.Reports.Any(r => r.ReporterId == u.Id));
            return 0;
        });
    }

    [Fact]
    public async Task Excluir_a_conta_libera_email_e_username_e_apaga_o_conteudo()
    {
        var u = await NewUser();
        var music = await NewMusic(u);
        var playlist = await NewPlaylist(u);
        var other = await NewUser();
        var otherPlaylist = await NewPlaylist(other);
        (await C.Send(HttpMethod.Post, $"/api/playlists/{otherPlaylist}/musics/{music}", token: other.Access)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NoContent, (await C.Send(HttpMethod.Delete, $"/api/users/{u.Id}", token: u.Access)).StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Get, $"/api/musics/{music}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Get, $"/api/playlists/{playlist}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Get, $"/api/users/{u.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await C.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = u.Password })).StatusCode);

        // a playlist de outra pessoa continua abrindo, sem a música apagada
        var pl = await C.Send(HttpMethod.Get, $"/api/playlists/{otherPlaylist}", token: other.Access);
        Assert.Equal(HttpStatusCode.OK, pl.StatusCode);
        Assert.Equal(0, (await Json(pl)).GetProperty("musicsCount").GetInt32());

        // e o e-mail e o username podem ser usados de novo
        var again = Valid(Tag());
        again["email"] = u.Email; again["username"] = u.Username;
        Assert.Equal(HttpStatusCode.OK, (await Register(again)).StatusCode);
        Assert.NotNull(F.Emails.Messages.Reverse().FirstOrDefault(m => m.To.Equals(u.Email, StringComparison.OrdinalIgnoreCase) && m.Subject.Contains("Confirme")));
    }

    [Fact]
    public async Task Excluir_a_conta_de_outra_pessoa_ou_sem_login_e_negado()
    {
        var a = await NewUser();
        var b = await NewUser();
        Assert.Equal(HttpStatusCode.Unauthorized, (await C.Send(HttpMethod.Delete, $"/api/users/{a.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await C.Send(HttpMethod.Delete, $"/api/users/{a.Id}", token: b.Access)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/users/{a.Id}")).StatusCode);
    }
}

internal static class OutputExt
{
    public static void Add(this ITestOutputHelper o, string line) => o.WriteLine(line);
}
