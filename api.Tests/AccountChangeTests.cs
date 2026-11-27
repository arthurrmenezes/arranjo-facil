using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ArranjoFacil.API.Tests.Infrastructure;
using Microsoft.AspNetCore.WebUtilities;

namespace ArranjoFacil.API.Tests;

/// <summary>Trocar a senha e o e-mail com a conta aberta.</summary>
[Collection("api")]
public class AccountChangeTests
{
    private const string NovaSenha = "nova-senha-forte-2026";

    private readonly ApiFactory _f;
    private readonly HttpClient _c;

    public AccountChangeTests(ApiFactory f)
    {
        _f = f;
        _c = f.Client();
    }

    private Task<HttpResponseMessage> ChangePassword(TestUser u, string? current, string next) =>
        _c.Send(HttpMethod.Post, "/api/auth/change-password", new { currentPassword = current, newPassword = next }, u.Access, u.Ip);

    // ───────── Senha ─────────

    [Fact]
    public async Task Trocar_senha_exige_a_senha_atual_e_erro_nao_e_401()
    {
        var u = await Api.NewUser(_f, _c);

        var wrong = await ChangePassword(u, "senha-errada-123", NovaSenha);
        // 400, nunca 401: o site trata 401 como "sessão vencida" e deslogaria a pessoa
        Assert.Equal(HttpStatusCode.BadRequest, wrong.StatusCode);
        Assert.Contains("incorreta", await wrong.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.BadRequest, (await ChangePassword(u, null, NovaSenha)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ChangePassword(u, u.Password, u.Password)).StatusCode);
        // a senha antiga continua valendo
        await Api.Login(_c, u.Email, u.Password, u.Ip);
    }

    [Fact]
    public async Task Trocar_senha_derruba_os_outros_aparelhos_mas_mantem_este_logado()
    {
        var u = await Api.NewUser(_f, _c);
        var (_, outroAparelho) = await Api.Login(_c, u.Email, u.Password, u.Ip);

        var res = await ChangePassword(u, u.Password, NovaSenha);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();

        // sessões antigas (inclusive a deste aparelho) morrem, e a resposta traz uma sessão nova
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = outroAparelho })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh })).StatusCode);
        var novoRefresh = body.GetProperty("refreshToken").GetString()!;
        Assert.Equal(HttpStatusCode.OK, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = novoRefresh })).StatusCode);

        // só a senha nova funciona, e o dono é avisado por e-mail
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = u.Password }, ip: u.Ip)).StatusCode);
        await Api.Login(_c, u.Email, NovaSenha, u.Ip);
        Assert.NotNull(_f.Emails.Last(u.Email, "senha foi alterada"));
    }

    [Fact]
    public async Task Senha_fraca_e_recusada()
    {
        var u = await Api.NewUser(_f, _c);
        Assert.Equal(HttpStatusCode.BadRequest, (await ChangePassword(u, u.Password, "123")).StatusCode);
    }

    [Fact]
    public async Task Trocar_senha_sem_estar_logado_e_401()
    {
        var res = await _c.Send(HttpMethod.Post, "/api/auth/change-password", new { currentPassword = "x", newPassword = NovaSenha });
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Chutar_a_senha_atual_em_sequencia_e_barrado()
    {
        var u = await Api.NewUser(_f, _c);
        for (var i = 0; i < 9; i++) await ChangePassword(u, "errada-errada-123", NovaSenha);

        // limite de tentativas (429) ou bloqueio da conta (400): de um jeito ou de outro, a senha certa não passa
        var res = await ChangePassword(u, u.Password, NovaSenha);
        Assert.NotEqual(HttpStatusCode.OK, res.StatusCode);
    }

    // ───────── E-mail ─────────

    private Task<HttpResponseMessage> RequestEmailChange(TestUser u, string newEmail, string? password) =>
        _c.Send(HttpMethod.Post, "/api/auth/change-email", new { newEmail, password }, u.Access, u.Ip);

    private static string NewAddress() => $"novo.{Guid.NewGuid().ToString("N")[..8]}@exemplo.com";

    private async Task<HttpResponseMessage> ConfirmFromMail(string newEmail)
    {
        var mail = _f.Emails.Last(newEmail, "novo e-mail")!;
        var q = QueryHelpers.ParseQuery(new Uri(Api.LinkFrom(mail.Html)).Query);
        return await _c.Send(HttpMethod.Post, "/api/auth/confirm-email-change",
            new { userId = q["userId"].ToString(), newEmail = q["email"].ToString(), token = q["token"].ToString() });
    }

    [Fact]
    public async Task Trocar_email_so_vale_depois_de_abrir_o_link_enviado_ao_novo_endereco()
    {
        var u = await Api.NewUser(_f, _c);
        var novo = NewAddress();

        Assert.Equal(HttpStatusCode.OK, (await RequestEmailChange(u, novo, u.Password)).StatusCode);

        // antes do link: o e-mail antigo segue valendo; o antigo é avisado
        await Api.Login(_c, u.Email, u.Password, u.Ip);
        Assert.NotNull(_f.Emails.Last(u.Email, "troca de e-mail"));
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/login", new { email = novo, password = u.Password }, ip: u.Ip)).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await ConfirmFromMail(novo)).StatusCode);

        // agora entra com o novo e não com o antigo; as sessões antigas caíram
        await Api.Login(_c, novo, u.Password, u.Ip);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = u.Password }, ip: u.Ip)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh })).StatusCode);
        Assert.NotNull(_f.Emails.Last(u.Email, "e-mail foi alterado"));
    }

    [Fact]
    public async Task Trocar_email_exige_a_senha_certa()
    {
        var u = await Api.NewUser(_f, _c);
        var novo = NewAddress();

        Assert.Equal(HttpStatusCode.BadRequest, (await RequestEmailChange(u, novo, "senha-errada-123")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await RequestEmailChange(u, novo, null)).StatusCode);
        Assert.Null(_f.Emails.Last(novo, "novo e-mail"));
    }

    [Theory]
    [InlineData("nao-e-email")]
    [InlineData("a@b")]
    [InlineData("")]
    public async Task Email_invalido_e_recusado(string novo)
    {
        var u = await Api.NewUser(_f, _c);
        Assert.Equal(HttpStatusCode.BadRequest, (await RequestEmailChange(u, novo, u.Password)).StatusCode);
    }

    [Fact]
    public async Task Email_ja_em_uso_responde_igual_e_nao_envia_nada()
    {
        var a = await Api.NewUser(_f, _c);
        var b = await Api.NewUser(_f, _c);

        var res = await RequestEmailChange(a, b.Email, a.Password);

        // não revela que o e-mail tem conta
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Null(_f.Emails.Last(b.Email, "novo e-mail"));
    }

    [Fact]
    public async Task Link_de_troca_de_email_so_funciona_uma_vez_e_nao_serve_para_outro_endereco()
    {
        var u = await Api.NewUser(_f, _c);
        var novo = NewAddress();
        await RequestEmailChange(u, novo, u.Password);
        var mail = _f.Emails.Last(novo, "novo e-mail")!;
        var q = QueryHelpers.ParseQuery(new Uri(Api.LinkFrom(mail.Html)).Query);

        // o token vale só para o endereço pedido
        var other = await _c.Send(HttpMethod.Post, "/api/auth/confirm-email-change",
            new { userId = q["userId"].ToString(), newEmail = NewAddress(), token = q["token"].ToString() });
        Assert.Equal(HttpStatusCode.BadRequest, other.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await ConfirmFromMail(novo)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ConfirmFromMail(novo)).StatusCode);
    }

    [Fact]
    public async Task Trocar_email_sem_estar_logado_e_401()
    {
        var res = await _c.Send(HttpMethod.Post, "/api/auth/change-email", new { newEmail = NewAddress(), password = "x" });
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }
}
