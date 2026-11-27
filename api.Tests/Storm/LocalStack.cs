using System.Text.Json;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Tests.Infrastructure;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit.Abstractions;

namespace ArranjoFacil.API.Tests.Storm;

/// <summary>
/// FERRAMENTA de desenvolvimento (não é teste): sobe a API de verdade (Kestrel) com banco em memória e e-mail falso,
/// para dirigir o site no navegador sem tocar no banco de produção nem mandar e-mail de verdade.
///
/// Como usar:  AF_LOCALSTACK=1 dotnet test --filter LocalStack   (porta 5299; encerra ao criar o arquivo "stop" na pasta temp)
///   - E-mails enviados:   GET http://localhost:5299/__outbox
///   - Admin de teste:     admin.stack@exemplo.com  (a senha vem de AF_STACK_ADMIN_PASSWORD)
/// </summary>
public class LocalStackFactory : ApiFactory
{
    public LocalStackFactory() => UseKestrel(5299);

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureTestServices(services => services.AddTransient<IStartupFilter>(_ => new OutboxFilter(Emails)));
    }

    private sealed class OutboxFilter : IStartupFilter
    {
        private readonly FakeEmailService _emails;
        public OutboxFilter(FakeEmailService emails) => _emails = emails;

        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            app.Use(async (ctx, nxt) =>
            {
                if (ctx.Request.Path == "/__outbox")
                {
                    ctx.Response.ContentType = "application/json";
                    await ctx.Response.WriteAsync(JsonSerializer.Serialize(_emails.Messages.Select(m => new { m.To, m.Subject, link = System.Text.RegularExpressions.Regex.Match(m.Html, "href='([^']+)'").Groups[1].Value })));
                    return;
                }
                await nxt();
            });
            next(app);
        };
    }
}

public class LocalStack
{
    private readonly ITestOutputHelper _out;
    public LocalStack(ITestOutputHelper o) => _out = o;

    [Fact]
    public async Task Subir_a_pilha_local_para_testar_no_navegador()
    {
        if (Environment.GetEnvironmentVariable("AF_LOCALSTACK") != "1") return; // só roda quando pedido

        var adminPassword = Environment.GetEnvironmentVariable("AF_STACK_ADMIN_PASSWORD") ?? throw new InvalidOperationException("defina AF_STACK_ADMIN_PASSWORD");
        Environment.SetEnvironmentVariable("AllowedOrigins__1", "http://localhost:5174");

        using var factory = new LocalStackFactory();
        factory.StartServer();

        await factory.WithScope(async sp =>
        {
            var um = sp.GetRequiredService<UserManager<ApplicationUser>>();
            var rm = sp.GetRequiredService<RoleManager<IdentityRole>>();
            if (!await rm.RoleExistsAsync(Roles.Admin)) await rm.CreateAsync(new IdentityRole(Roles.Admin));
            var admin = new ApplicationUser { UserName = "admin_stack", Email = "admin.stack@exemplo.com", Name = "Admin da Pilha", EmailConfirmed = true, AcceptedTermsAt = DateTime.UtcNow };
            var r = await um.CreateAsync(admin, adminPassword);
            if (!r.Succeeded) throw new InvalidOperationException(string.Join(";", r.Errors.Select(e => e.Description)));
            await um.AddToRoleAsync(admin, Roles.Admin);
        });

        var stop = Path.Combine(Path.GetTempPath(), "af-stack-stop");
        if (File.Exists(stop)) File.Delete(stop);
        _out.WriteLine("PILHA PRONTA em http://localhost:5299 (crie o arquivo " + stop + " para encerrar)");
        File.WriteAllText(Path.Combine(Path.GetTempPath(), "af-stack-ready"), DateTime.UtcNow.ToString("O"));

        var until = DateTime.UtcNow.AddMinutes(120);
        while (!File.Exists(stop) && DateTime.UtcNow < until) await Task.Delay(1000);
        File.Delete(Path.Combine(Path.GetTempPath(), "af-stack-ready"));
    }
}
