using ArranjoFacil.API.Data;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using System.Text;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);

// Corpo das requisições limitado a 2 MB (a maior coisa enviada é uma imagem de até 1 MB).
// O padrão do Kestrel é 30 MB, o que facilita ataques de esgotamento de memória.
builder.WebHost.ConfigureKestrel(o =>
{
    o.Limits.MaxRequestBodySize = 2 * 1024 * 1024;
    o.AddServerHeader = false;
});

builder.Services.AddControllers(o => o.Filters.Add<RejectNulCharactersFilter>())
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
    });
builder.Services.AddScoped<TokenService>();
builder.Services.AddScoped<SessionService>();
builder.Services.AddHttpClient<IEmailService, BrevoEmailService>(c => c.Timeout = TimeSpan.FromSeconds(15));
builder.Services.AddScoped<ModerationService>();
builder.Services.AddScoped<LoginGuard>();
builder.Services.AddSingleton<GhostLockouts>();
builder.Services.AddSingleton<EmailThrottle>();
builder.Services.AddSingleton<KeyedLocks>();
builder.Services.AddMemoryCache();
builder.Services.AddResponseCompression(o => o.EnableForHttps = true);

// Rate limiting (anti-bot / anti-spam / anti-força bruta), sempre pelo IP REAL (ver ClientIp)
// - global:       300 requisições por minuto por visitante, em qualquer rota
// - "auth":       login, cadastro, recuperação de senha: 10 por minuto por IP
// - "auth-refresh": renovação de sessão e logout: 30 por minuto por IP
// - "write":      criação/edição de conteúdo, favoritos, denúncias: 30 por minuto por usuário
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (ctx, ct) =>
    {
        if (ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry))
            ctx.HttpContext.Response.Headers.RetryAfter = ((int)retry.TotalSeconds).ToString();
        ctx.HttpContext.Response.ContentType = "text/plain; charset=utf-8";
        await ctx.HttpContext.Response.WriteAsync("Muitas requisições. Aguarde um pouco e tente novamente.", ct);
    };

    static string UserOrIp(HttpContext ctx) =>
        ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value is { } id ? "u:" + id : "ip:" + ClientIp.Get(ctx);

    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
        RateLimitPartition.GetFixedWindowLimiter("ip:" + ClientIp.Get(ctx), _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 300,
            Window = TimeSpan.FromMinutes(1),
        }));

    options.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter("ip:" + ClientIp.Get(ctx), _ => new FixedWindowRateLimiterOptions
    {
        PermitLimit = 10,
        Window = TimeSpan.FromMinutes(1),
    }));

    options.AddPolicy("auth-refresh", ctx => RateLimitPartition.GetFixedWindowLimiter("ip:" + ClientIp.Get(ctx), _ => new FixedWindowRateLimiterOptions
    {
        PermitLimit = 30,
        Window = TimeSpan.FromMinutes(1),
    }));

    options.AddPolicy("write", ctx => RateLimitPartition.GetFixedWindowLimiter(UserOrIp(ctx), _ => new FixedWindowRateLimiterOptions
    {
        PermitLimit = 30,
        Window = TimeSpan.FromMinutes(1),
    }));
});

// Swagger (só em desenvolvimento)
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "Arranjo Fácil API", Version = "v1" });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Description = "JWT Authorization header using the Bearer scheme.",
        Name = "Authorization",
        In = ParameterLocation.Header,
        Type = SecuritySchemeType.ApiKey,
        Scheme = "Bearer"
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } },
            new string[] {}
        }
    });
});

// Database
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

// Identity
builder.Services.AddIdentity<ApplicationUser, IdentityRole>(options =>
{
    // Senha: mínimo 8 caracteres + bloqueio das senhas mais comuns (CommonPasswordValidator).
    // Sem exigência de símbolos/maiúsculas: frases longas são mais seguras e fáceis de lembrar.
    options.Password.RequireDigit = false;
    options.Password.RequireLowercase = false;
    options.Password.RequireUppercase = false;
    options.Password.RequireNonAlphanumeric = false;
    options.Password.RequiredLength = 8;

    // Um e-mail = uma conta
    options.User.RequireUniqueEmail = true;
    // Username estilo Instagram: letras, números, ponto e sublinhado
    options.User.AllowedUserNameCharacters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._";

    // Bloqueio após senhas erradas seguidas (o limite por IP segura a força bruta em massa)
    options.Lockout.AllowedForNewUsers = true;
    options.Lockout.MaxFailedAccessAttempts = 8;
    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(10);
})
.AddUserValidator<ReservedUsernameValidator>()
.AddPasswordValidator<CommonPasswordValidator>()
.AddErrorDescriber<PortugueseIdentityErrorDescriber>()
.AddEntityFrameworkStores<ApplicationDbContext>()
.AddDefaultTokenProviders();

// Links de confirmação de e-mail e redefinição de senha valem por 24 horas
builder.Services.Configure<DataProtectionTokenProviderOptions>(o => o.TokenLifespan = TimeSpan.FromHours(24));

// JWT Authentication
var jwtSettings = builder.Configuration.GetSection("JwtSettings");
var secretKey = jwtSettings.GetValue<string>("Secret");
if (string.IsNullOrWhiteSpace(secretKey))
    throw new InvalidOperationException("JwtSettings:Secret não configurado.");
var weakJwtSecret = Encoding.UTF8.GetByteCount(secretKey) < 32;

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        RequireExpirationTime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtSettings.GetValue<string>("Issuer"),
        ValidAudience = jwtSettings.GetValue<string>("Audience"),
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey)),
        // Só aceita o algoritmo que nós mesmos usamos (bloqueia "alg: none" e confusão de algoritmos)
        ValidAlgorithms = new[] { SecurityAlgorithms.HmacSha256 },
        // Tolerância de relógio pequena: token vencido deixa de valer em até 30 s
        ClockSkew = TimeSpan.FromSeconds(30),
    };
});

// CORS: só os sites oficiais. Sem cookies (o login vai no cabeçalho Authorization).
var allowedOrigins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
// O site local (npm run dev) só é aceito quando a API roda em desenvolvimento; em produção ficam só os sites oficiais
if (builder.Environment.IsDevelopment()) allowedOrigins = allowedOrigins.Append("http://localhost:5173").Distinct().ToArray();
builder.Services.AddCors(options =>
{
    options.AddPolicy("Site", policy =>
        policy.WithOrigins(allowedOrigins)
              .WithMethods("GET", "POST", "PUT", "DELETE")
              .WithHeaders("Authorization", "Content-Type", "Accept")
              .SetPreflightMaxAge(TimeSpan.FromHours(1)));
});

// Atrás do Cloudflare/Render a conexão chega como HTTP; o proxy informa o protocolo original.
// Só o protocolo é aproveitado daqui; o IP real vem de ClientIp (CF-Connecting-IP).
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear();
    o.KnownProxies.Clear();
});

builder.Services.AddHsts(o =>
{
    o.MaxAge = TimeSpan.FromDays(365);
    o.IncludeSubDomains = true;
});

var app = builder.Build();

if (weakJwtSecret)
    app.Logger.LogCritical("JwtSettings:Secret tem menos de 32 caracteres: use uma chave aleatória longa (64+ caracteres).");

app.UseForwardedHeaders();

// Cabeçalhos de segurança em todas as respostas da API
app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h["X-Content-Type-Options"] = "nosniff";
    h["Referrer-Policy"] = "no-referrer";
    h["X-Frame-Options"] = "DENY";
    h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=()";
    // As imagens (avatar/capa) são exibidas pelo site em outro domínio
    h["Cross-Origin-Resource-Policy"] = "cross-origin";
    if (!ctx.Request.Path.StartsWithSegments("/swagger"))
        h["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";
    await next();
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseResponseCompression();
app.UseCors("Site");

app.UseAuthentication();
app.UseAuthorization();

// Token ainda válido de uma conta banida ou EXCLUÍDA não consegue criar/alterar nada.
// (Conta excluída: o token vale por até 15 minutos; sem esta conferência, criar playlist ou denunciar
// batia na chave estrangeira do banco e virava erro 500.)
app.Use(async (ctx, next) =>
{
    if (!HttpMethods.IsGet(ctx.Request.Method) && ctx.User.Identity?.IsAuthenticated == true)
    {
        var uid = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (uid != null)
        {
            var db = ctx.RequestServices.GetRequiredService<ApplicationDbContext>();
            var account = await db.Users.AsNoTracking().Where(u => u.Id == uid)
                .Select(u => new { u.BannedAt, u.LockoutEnd }).FirstOrDefaultAsync();
            if (account == null)
            {
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await ctx.Response.WriteAsync("Conta não encontrada.");
                return;
            }
            if (account.BannedAt != null && account.LockoutEnd != null && account.LockoutEnd > DateTimeOffset.UtcNow)
            {
                ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                await ctx.Response.WriteAsync("Conta suspensa.");
                return;
            }
        }
    }
    await next();
});

app.UseRateLimiter();

app.MapControllers();

// Saúde da API (para monitoramento). Mostra o IP como a API enxerga quem chamou.
app.MapGet("/api/health", (HttpContext ctx) => Results.Ok(new { status = "ok", time = DateTime.UtcNow, yourIp = ClientIp.Get(ctx) }));

// Apply Migrations
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    // Nos testes automatizados o banco é um SQLite temporário em memória (criado do zero)
    if (app.Environment.IsEnvironment("Testing")) db.Database.EnsureCreated();
    else db.Database.Migrate();

    // Texto de busca das músicas e playlists antigas (só faz algo na primeira subida depois da migração)
    await SearchBackfill.RunAsync(db);

    // Garante o papel Admin e promove os e-mails listados em "Admin:Emails"
    var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
    if (!await roleManager.RoleExistsAsync(Roles.Admin))
        await roleManager.CreateAsync(new IdentityRole(Roles.Admin));

    var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
    var adminEmails = builder.Configuration.GetSection("Admin:Emails").Get<string[]>() ?? Array.Empty<string>();
    foreach (var email in adminEmails.Where(e => !string.IsNullOrWhiteSpace(e)))
    {
        var normalized = userManager.NormalizeEmail(email.Trim());
        var adminUser = await userManager.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalized);
        // Só promove contas com e-mail confirmado (evita alguém registrar o e-mail antes do dono)
        if (adminUser != null && adminUser.EmailConfirmed && !await userManager.IsInRoleAsync(adminUser, Roles.Admin))
            await userManager.AddToRoleAsync(adminUser, Roles.Admin);
    }

    if (app.Environment.IsDevelopment())
        app.Logger.LogWarning("ATENÇÃO: confira se ConnectionStrings:DefaultConnection do desenvolvimento NÃO é o banco de produção.");
}

app.Run();

/// <summary>Exposto para os testes automatizados (WebApplicationFactory).</summary>
public partial class Program { }
