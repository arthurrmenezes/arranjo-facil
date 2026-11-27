using System.Net;
using System.Net.Http.Json;
using ArranjoFacil.API.Services;
using ArranjoFacil.API.Tests.Infrastructure;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Tests;

[Collection("api")]
public class AuthAndSessionTests
{
    private readonly ApiFactory _f;
    private readonly HttpClient _c;

    public AuthAndSessionTests(ApiFactory f)
    {
        _f = f;
        _c = f.Client();
    }

    // ───────── B4: e-mail com maiúsculas ─────────
    [Fact]
    public async Task Login_funciona_com_email_em_maiusculas()
    {
        var suffix = Guid.NewGuid().ToString("N")[..6];
        var (_, email, _, password, ip) = await Api.RegisterAndConfirm(_f, _c, $"Maria.{suffix}@Exemplo.COM");
        var res = await _c.Send(HttpMethod.Post, "/api/auth/login", new { email = email.ToLowerInvariant(), password }, ip: ip);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var res2 = await _c.Send(HttpMethod.Post, "/api/auth/login", new { email = "  " + email.ToUpperInvariant() + " ", password }, ip: ip);
        Assert.Equal(HttpStatusCode.OK, res2.StatusCode);
    }

    // ───────── B5: um e-mail = uma conta, sem revelar quem tem conta ─────────
    [Fact]
    public async Task Email_duplicado_nao_cria_segunda_conta_e_nao_revela()
    {
        var (_, email, _, _, _) = await Api.RegisterAndConfirm(_f, _c);
        var before = _f.Emails.Messages.Count;

        var dup = await _c.Send(HttpMethod.Post, "/api/auth/register",
            new { username = "outro_" + Guid.NewGuid().ToString("N")[..6], email = email.ToUpperInvariant(), name = "Outra", password = "outra-senha-boa-2026", acceptTerms = true });
        var fresh = await _c.Send(HttpMethod.Post, "/api/auth/register",
            new { username = "novo_" + Guid.NewGuid().ToString("N")[..6], email = $"novo.{Guid.NewGuid():N}@exemplo.com", name = "Novo", password = "outra-senha-boa-2026", acceptTerms = true });

        Assert.Equal(HttpStatusCode.OK, dup.StatusCode);
        Assert.Equal(await fresh.Content.ReadAsStringAsync(), await dup.Content.ReadAsStringAsync()); // mesma resposta: não revela
        var normalized = email.ToUpperInvariant();
        Assert.Equal(1, _f.WithDb(db => db.Users.Count(u => u.NormalizedEmail == normalized)));
        Assert.True(_f.Emails.Messages.Count > before);
        Assert.NotNull(_f.Emails.Last(email, "Tentativa de cadastro"));
    }

    [Fact]
    public async Task Username_duplicado_ignora_maiusculas()
    {
        var u = await Api.NewUser(_f, _c);
        var res = await _c.Send(HttpMethod.Post, "/api/auth/register",
            new { username = u.Username.ToUpperInvariant(), email = $"x.{Guid.NewGuid():N}@exemplo.com", name = "X", password = "outra-senha-boa-2026", acceptTerms = true });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    // ───────── S11: senhas fracas ─────────
    [Theory]
    [InlineData("12345678")]
    [InlineData("senha123")]
    [InlineData("aaaaaaaa")]
    [InlineData("curta1")]
    public async Task Senha_fraca_ou_curta_e_recusada(string password)
    {
        var res = await _c.Send(HttpMethod.Post, "/api/auth/register",
            new { username = "fraca_" + Guid.NewGuid().ToString("N")[..6], email = $"fraca.{Guid.NewGuid():N}@exemplo.com", name = "Fraca", password, acceptTerms = true });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    // ───────── Enumeração de contas ─────────
    [Fact]
    public async Task Conta_nao_confirmada_so_e_revelada_com_a_senha_certa()
    {
        var email = $"pendente.{Guid.NewGuid():N}@exemplo.com";
        var ip = Api.NewIp();
        (await _c.Send(HttpMethod.Post, "/api/auth/register",
            new { username = "pend_" + Guid.NewGuid().ToString("N")[..6], email, name = "Pendente", password = "senha-certa-2026", acceptTerms = true }, ip: ip)).EnsureSuccessStatusCode();

        var wrong = await _c.Send(HttpMethod.Post, "/api/auth/login", new { email, password = "senha-errada-2026" }, ip: ip);
        var nobody = await _c.Send(HttpMethod.Post, "/api/auth/login", new { email = $"ninguem.{Guid.NewGuid():N}@exemplo.com", password = "senha-errada-2026" }, ip: ip);
        var right = await _c.Send(HttpMethod.Post, "/api/auth/login", new { email, password = "senha-certa-2026" }, ip: ip);

        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        Assert.Equal(await nobody.Content.ReadAsStringAsync(), await wrong.Content.ReadAsStringAsync()); // igual a conta inexistente
        Assert.Contains("confirmado", await right.Content.ReadAsStringAsync());
    }

    // ───────── B2: vários aparelhos ─────────
    [Fact]
    public async Task Dois_aparelhos_continuam_logados()
    {
        var u = await Api.NewUser(_f, _c);
        var (_, refresh2) = await Api.Login(_c, u.Email, u.Password, u.Ip);

        var r1 = await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh });
        var r2 = await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = refresh2 });
        Assert.Equal(HttpStatusCode.OK, r1.StatusCode);
        Assert.Equal(HttpStatusCode.OK, r2.StatusCode);
    }

    // ───────── B3: validade deslizante + rotação ─────────
    [Fact]
    public async Task Renovacao_troca_o_token_e_estende_a_validade()
    {
        var u = await Api.NewUser(_f, _c);
        var res = await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh });
        var body = await res.Content.ReadFromJsonAsync<Api.LoginBody>();
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.NotEqual(u.Refresh, body!.RefreshToken);

        var hash = SessionService.Hash(body.RefreshToken);
        var expires = _f.WithDb(db => db.UserSessions.Single(s => s.TokenHash == hash).ExpiresAt);
        Assert.True(expires > DateTime.UtcNow.AddDays(29));
        // O token puro nunca fica no banco
        Assert.False(_f.WithDb(db => db.UserSessions.Any(s => s.TokenHash == body.RefreshToken)));
    }

    // ───────── B1 (lado do servidor): duas abas renovando juntas ─────────
    [Fact]
    public async Task Duas_renovacoes_simultaneas_com_o_mesmo_token_funcionam()
    {
        var u = await Api.NewUser(_f, _c);
        var a = _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh });
        var b = _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh });
        var results = await Task.WhenAll(a, b);
        Assert.All(results, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
    }

    // ───────── Roubo de token: reapresentar token antigo derruba a sessão ─────────
    [Fact]
    public async Task Token_antigo_reapresentado_depois_do_prazo_encerra_a_sessao()
    {
        var u = await Api.NewUser(_f, _c);
        var first = await (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh })).Content.ReadFromJsonAsync<Api.LoginBody>();

        // Simula que o prazo de tolerância já passou
        var oldHash = SessionService.Hash(u.Refresh);
        _f.WithDb(db => db.UserSessions.Where(s => s.PreviousTokenHash == oldHash)
            .ExecuteUpdate(x => x.SetProperty(s => s.PreviousValidUntil, DateTime.UtcNow.AddMinutes(-5))));

        var attacker = await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh });
        Assert.Equal(HttpStatusCode.Unauthorized, attacker.StatusCode);

        // A sessão foi encerrada: nem o token "bom" funciona mais (o ladrão também perde o acesso)
        var victim = await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = first!.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, victim.StatusCode);
    }

    [Fact]
    public async Task Logout_encerra_so_este_aparelho_e_logout_all_encerra_todos()
    {
        var u = await Api.NewUser(_f, _c);
        var (access2, refresh2) = await Api.Login(_c, u.Email, u.Password, u.Ip);
        var (_, refresh3) = await Api.Login(_c, u.Email, u.Password, u.Ip);

        Assert.Equal(HttpStatusCode.NoContent, (await _c.Send(HttpMethod.Post, "/api/auth/logout", new { refreshToken = u.Refresh })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = refresh2 })).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await _c.Send(HttpMethod.Post, "/api/auth/logout-all", token: access2)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = refresh3 })).StatusCode);
    }

    [Fact]
    public async Task Ninguem_encerra_sessao_de_outra_pessoa()
    {
        var a = await Api.NewUser(_f, _c);
        var b = await Api.NewUser(_f, _c);
        var sessionsA = await (await _c.Send(HttpMethod.Get, "/api/auth/sessions", token: a.Access)).Content.ReadFromJsonAsync<List<SessionItem>>();
        var res = await _c.Send(HttpMethod.Delete, $"/api/auth/sessions/{sessionsA![0].Id}", token: b.Access);
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = a.Refresh })).StatusCode);
    }

    private record SessionItem(Guid Id);

    // ───────── Redefinir senha derruba todas as sessões ─────────
    [Fact]
    public async Task Redefinir_senha_encerra_todas_as_sessoes()
    {
        var u = await Api.NewUser(_f, _c);
        var (_, refresh2) = await Api.Login(_c, u.Email, u.Password, u.Ip);

        (await _c.Send(HttpMethod.Post, "/api/auth/forgot-password", new { email = u.Email })).EnsureSuccessStatusCode();
        var mail = _f.Emails.Last(u.Email, "Redefinição")!;
        var q = QueryHelpers.ParseQuery(new Uri(Api.LinkFrom(mail.Html)).Query);
        var reset = await _c.Send(HttpMethod.Post, "/api/auth/reset-password", new { email = u.Email, token = q["token"].ToString(), newPassword = "nova-senha-forte-2026" });
        Assert.Equal(HttpStatusCode.OK, reset.StatusCode);

        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = refresh2 })).StatusCode);
        // O link de redefinição só vale uma vez
        var again = await _c.Send(HttpMethod.Post, "/api/auth/reset-password", new { email = u.Email, token = q["token"].ToString(), newPassword = "outra-senha-forte-2026" });
        Assert.Equal(HttpStatusCode.BadRequest, again.StatusCode);
    }

    // ───────── S1: login com Google ─────────
    [Theory]
    [InlineData("lixo")]
    [InlineData("eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJhdWQiOiJvdXRyby1hcHAiLCJlbWFpbCI6InZpdGltYUBnbWFpbC5jb20ifQ.assinatura")]
    public async Task Google_recusa_token_invalido_ou_de_outro_app_sem_vazar_detalhes(string token)
    {
        var res = await _c.Send(HttpMethod.Post, "/api/auth/google", new { token });
        var text = await res.Content.ReadAsStringAsync();
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
        Assert.DoesNotContain("Exception", text);
        Assert.DoesNotContain("JWT", text);
    }

    [Fact]
    public async Task Refresh_com_lixo_nao_quebra_a_api()
    {
        foreach (var junk in new[] { "", "x", new string('a', 5000), "' OR 1=1 --" })
        {
            var res = await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { accessToken = junk, refreshToken = junk });
            Assert.True(res.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.BadRequest, $"status {res.StatusCode} para '{junk[..Math.Min(10, junk.Length)]}'");
        }
    }
}
