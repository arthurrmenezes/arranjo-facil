using Microsoft.EntityFrameworkCore.Infrastructure;
using System.Collections.Concurrent;
using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using System.Text.RegularExpressions;
using ArranjoFacil.API.Data;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.IdentityModel.Tokens;

namespace ArranjoFacil.API.Tests.Infrastructure;

/// <summary>E-mails "enviados" ficam guardados aqui, para os testes lerem links de confirmação.</summary>
public class FakeEmailService : IEmailService
{
    public record Sent(string To, string Subject, string Html);
    public ConcurrentQueue<Sent> Messages { get; } = new();

    public Task SendEmailAsync(string toName, string toEmail, string subject, string htmlContent, CancellationToken cancellationToken = default)
    {
        Messages.Enqueue(new Sent(toEmail, subject, htmlContent));
        return Task.CompletedTask;
    }

    public Sent? Last(string to, string subjectContains) =>
        Messages.Reverse().FirstOrDefault(m => m.To.Equals(to, StringComparison.OrdinalIgnoreCase) && m.Subject.Contains(subjectContains));
}

/// <summary>
/// Sobe a API inteira em memória, com um banco SQLite temporário só dos testes.
/// A connection string real é trocada por uma inválida: se algo tentar usar o PostgreSQL, falha
/// em vez de mexer no banco de produção.
/// </summary>
public class ApiFactory : WebApplicationFactory<Program>
{
    public const string JwtSecret = "chave-de-teste-somente-para-testes-automatizados-0123456789-abcdef";
    public const string GoogleClientId = "123456-teste.apps.googleusercontent.com";
    public const string AllowedOrigin = "https://arranjo-facil.vercel.app";

    private readonly SqliteConnection _db = new("DataSource=:memory:");
    public FakeEmailService Emails { get; } = new();

    static ApiFactory()
    {
        // Variáveis de ambiente têm prioridade sobre o appsettings.json local (que tem credenciais reais)
        Environment.SetEnvironmentVariable("ConnectionStrings__DefaultConnection", "Host=banco-invalido.test;Database=x;Username=x;Password=x;Timeout=1");
        Environment.SetEnvironmentVariable("JwtSettings__Secret", JwtSecret);
        Environment.SetEnvironmentVariable("JwtSettings__Issuer", "CifraAPI");
        Environment.SetEnvironmentVariable("JwtSettings__Audience", "CifraClient");
        Environment.SetEnvironmentVariable("JwtSettings__ExpiryMinutes", "15");
        Environment.SetEnvironmentVariable("Google__ClientId", GoogleClientId);
        Environment.SetEnvironmentVariable("Network__TrustCloudflare", "true");
        Environment.SetEnvironmentVariable("AllowedOrigins__0", AllowedOrigin);
        Environment.SetEnvironmentVariable("App__FrontendUrl", "https://site.test");
        Environment.SetEnvironmentVariable("Admin__Emails__0", "nao-existe@teste.local");
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureTestServices(services =>
        {
            _db.Open();
            services.RemoveAll<DbContextOptions<ApplicationDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<ApplicationDbContext>>(); // EF 9+: guarda a configuração do Npgsql
            services.AddDbContext<ApplicationDbContext>(o => o.UseSqlite(_db));

            services.RemoveAll<IEmailService>();
            services.AddSingleton<IEmailService>(Emails);
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing) _db.Dispose();
    }

    public HttpClient Client() => CreateClient(new WebApplicationFactoryClientOptions
    {
        BaseAddress = new Uri("https://localhost"),
        AllowAutoRedirect = false,
    });

    public T WithDb<T>(Func<ApplicationDbContext, T> action)
    {
        using var scope = Services.CreateScope();
        return action(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }

    public async Task WithScope(Func<IServiceProvider, Task> action)
    {
        using var scope = Services.CreateScope();
        await action(scope.ServiceProvider);
    }

    /// <summary>Gera um token JWT do jeito que quiser (para simular ataques).</summary>
    public static string MintToken(string userId, string? role = null, string secret = JwtSecret, string audience = "CifraClient",
        DateTime? expires = null, string issuer = "CifraAPI")
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, userId),
            new(ClaimTypes.NameIdentifier, userId),
            new(ClaimTypes.Name, "Teste"),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
        };
        if (role != null) claims.Add(new Claim(ClaimTypes.Role, role));
        var exp = expires ?? DateTime.UtcNow.AddMinutes(10);
        var token = new JwtSecurityToken(issuer, audience, claims, notBefore: exp.AddMinutes(-20), expires: exp,
            signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)), SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    /// <summary>Token sem assinatura ("alg": "none"), ataque clássico contra JWT.</summary>
    public static string MintUnsignedToken(string userId, string role)
    {
        static string B64(string s) => Base64UrlEncoder.Encode(s);
        var exp = DateTimeOffset.UtcNow.AddMinutes(10).ToUnixTimeSeconds();
        var header = B64("{\"alg\":\"none\",\"typ\":\"JWT\"}");
        var payload = B64($"{{\"sub\":\"{userId}\",\"http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier\":\"{userId}\",\"http://schemas.microsoft.com/ws/2008/06/identity/claims/role\":\"{role}\",\"iss\":\"CifraAPI\",\"aud\":\"CifraClient\",\"exp\":{exp}}}");
        return $"{header}.{payload}.";
    }
}

/// <summary>Usuário de teste já confirmado e logado.</summary>
public record TestUser(string Id, string Email, string Username, string Password, string Access, string Refresh, string Ip);

/// <summary>Atalhos para os testes: cada usuário usa um "IP" diferente (cabeçalho do Cloudflare).</summary>
public static class Api
{
    private static int _ip = 10;
    public static string NewIp() => $"10.{Interlocked.Increment(ref _ip) % 250}.{Random.Shared.Next(1, 250)}.{Random.Shared.Next(1, 250)}";

    public static HttpRequestMessage Req(HttpMethod method, string url, object? body = null, string? token = null, string? ip = null)
    {
        var r = new HttpRequestMessage(method, url);
        if (body != null) r.Content = JsonContent.Create(body);
        if (token != null) r.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        r.Headers.Add("CF-Connecting-IP", ip ?? NewIp());
        return r;
    }

    public static Task<HttpResponseMessage> Send(this HttpClient c, HttpMethod m, string url, object? body = null, string? token = null, string? ip = null) =>
        c.SendAsync(Req(m, url, body, token, ip));

    public static string LinkFrom(string html) => Regex.Match(html, "href='([^']+)'").Groups[1].Value;

    public static async Task<(string userId, string email, string username, string password, string ip)> RegisterAndConfirm(ApiFactory f, HttpClient c, string? email = null)
    {
        var ip = NewIp();
        var suffix = Guid.NewGuid().ToString("N")[..8];
        email ??= $"pessoa.{suffix}@exemplo.com";
        var username = $"user_{suffix}";
        const string password = "violao-afinado-2026";

        var reg = await c.Send(HttpMethod.Post, "/api/auth/register", new { username, email, name = "Pessoa Teste", password, acceptTerms = true }, ip: ip);
        reg.EnsureSuccessStatusCode();

        var mail = f.Emails.Last(email, "Confirme") ?? throw new Exception("e-mail de confirmação não enviado");
        var q = QueryHelpers.ParseQuery(new Uri(LinkFrom(mail.Html)).Query);
        var confirm = await c.Send(HttpMethod.Post, "/api/auth/confirm-email", new { userId = q["userId"].ToString(), token = q["token"].ToString() }, ip: ip);
        confirm.EnsureSuccessStatusCode();
        return (q["userId"].ToString(), email, username, password, ip);
    }

    public static async Task<(string access, string refresh)> Login(HttpClient c, string email, string password, string? ip = null)
    {
        var res = await c.Send(HttpMethod.Post, "/api/auth/login", new { email, password }, ip: ip);
        res.EnsureSuccessStatusCode();
        var body = await res.Content.ReadFromJsonAsync<LoginBody>();
        return (body!.Token, body.RefreshToken);
    }

    public static async Task<TestUser> NewUser(ApiFactory f, HttpClient c)
    {
        var (id, email, username, password, ip) = await RegisterAndConfirm(f, c);
        var (access, refresh) = await Login(c, email, password, ip);
        return new TestUser(id, email, username, password, access, refresh, ip);
    }

    public record LoginBody(string Token, string RefreshToken);
}

[CollectionDefinition("api")]
public class ApiCollection : ICollectionFixture<ApiFactory> { }
