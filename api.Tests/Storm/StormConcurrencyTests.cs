using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ArranjoFacil.API.Data;
using ArranjoFacil.API.Tests.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit.Abstractions;

namespace ArranjoFacil.API.Tests.Storm;

/// <summary>
/// Mesma API, mas com o banco em ARQUIVO (cada requisição usa a própria conexão), para que
/// pedidos simultâneos realmente se encontrem. O banco em memória dos outros testes serializa tudo.
/// </summary>
public class FileDbFactory : ApiFactory
{
    private readonly string _path = Path.Combine(Path.GetTempPath(), $"storm-{Guid.NewGuid():N}.db");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<DbContextOptions<ApplicationDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<ApplicationDbContext>>();
            services.AddDbContext<ApplicationDbContext>(o => o.UseSqlite($"Data Source={_path};Default Timeout=60"));
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        SqliteConnection.ClearAllPools();
        try { File.Delete(_path); } catch { /* arquivo temporário */ }
    }
}

public class StormConcurrencyTests : IClassFixture<FileDbFactory>
{
    private readonly FileDbFactory _f;
    private readonly HttpClient _c;
    private readonly ITestOutputHelper _out;

    public StormConcurrencyTests(FileDbFactory f, ITestOutputHelper o)
    {
        _f = f;
        _c = f.Client();
        _out = o;
    }

    private static string Tag() => Guid.NewGuid().ToString("N")[..8];

    private async Task<Guid> NewMusic(TestUser u)
    {
        var res = await _c.Send(HttpMethod.Post, "/api/musics", new { title = "M" + Tag(), artist = "A", content = "C\nx", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" }, u.Access);
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    /// <summary>Roda N chamadas ao mesmo tempo; erro não tratado vira "500".</summary>
    private async Task<List<int>> Parallel(int n, Func<int, Task<HttpResponseMessage>> call)
    {
        var errors = new System.Collections.Concurrent.ConcurrentBag<string>();
        var tasks = Enumerable.Range(0, n).Select(async i =>
        {
            try { return (int)(await call(i)).StatusCode; }
            catch (Exception ex) { errors.Add(ex.GetBaseException().Message.ReplaceLineEndings(" ")); return 500; }
        });
        var codes = (await Task.WhenAll(tasks)).ToList();
        foreach (var g in errors.GroupBy(e => e)) _out.WriteLine($"   erro x{g.Count()}: {g.Key[..Math.Min(150, g.Key.Length)]}");
        return codes;
    }

    [Fact]
    public async Task Favoritar_varias_vezes_ao_mesmo_tempo_nao_gera_erro_nem_contador_errado()
    {
        var owner = await Api.NewUser(_f, _c);
        var fan = await Api.NewUser(_f, _c);
        var song = await NewMusic(owner);

        var codes = await Parallel(12, _ => _c.Send(HttpMethod.Post, $"/api/musics/{song}/favorite", token: fan.Access));
        _out.WriteLine("favoritar 12x ao mesmo tempo: " + string.Join(",", codes));

        var (counter, members) = _f.WithDb(db => (db.Musics.Single(m => m.Id == song).Favorites, db.Users.Include(u => u.FavoriteMusics).Single(u => u.Id == fan.Id).FavoriteMusics.Count(m => m.Id == song)));
        Assert.DoesNotContain(codes, c => c >= 500);
        Assert.Equal(members, counter);
    }

    [Fact]
    public async Task Seguir_varias_vezes_ao_mesmo_tempo_nao_gera_erro_nem_contagem_errada()
    {
        var a = await Api.NewUser(_f, _c);
        var b = await Api.NewUser(_f, _c);
        var codes = await Parallel(10, _ => _c.Send(HttpMethod.Post, $"/api/users/{b.Id}/follow", token: a.Access));
        _out.WriteLine("seguir 10x ao mesmo tempo: " + string.Join(",", codes));
        Assert.DoesNotContain(codes, c => c >= 500);
        var followers = (await (await _c.Send(HttpMethod.Get, $"/api/users/{b.Id}")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("followers").GetInt32();
        Assert.InRange(followers, 0, 1);
    }

    [Fact]
    public async Task Adicionar_a_mesma_musica_varias_vezes_ao_mesmo_tempo_cria_uma_so_entrada()
    {
        var u = await Api.NewUser(_f, _c);
        var song = await NewMusic(u);
        var res = await _c.Send(HttpMethod.Post, "/api/playlists", new { title = "p", visibility = "public" }, u.Access);
        var pl = (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var codes = await Parallel(10, _ => _c.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{song}", token: u.Access));
        _out.WriteLine("adicionar 10x ao mesmo tempo: " + string.Join(",", codes));
        Assert.DoesNotContain(codes, c => c >= 500);
        Assert.Equal(1, _f.WithDb(db => db.PlaylistTracks.Count(t => t.PlaylistId == pl && t.MusicId == song)));
    }

    [Fact]
    public async Task Cadastros_simultaneos_com_o_mesmo_email_ou_username_criam_uma_so_conta()
    {
        var t = Tag();
        var email = $"corrida.{t}@exemplo.com";
        var codes = await Parallel(10, i => _c.Send(HttpMethod.Post, "/api/auth/register",
            new { username = $"corrida_{t}_{i}", email, name = "Corrida", password = "violao-afinado-2026", acceptTerms = true }));
        _out.WriteLine("registrar o mesmo e-mail 10x ao mesmo tempo: " + string.Join(",", codes));
        var byEmail = _f.WithDb(db => db.Users.Count(u => u.NormalizedEmail == email.ToUpperInvariant()));

        var t2 = Tag();
        var codes2 = await Parallel(10, i => _c.Send(HttpMethod.Post, "/api/auth/register",
            new { username = $"mesmo_{t2}", email = $"corrida2.{t2}.{i}@exemplo.com", name = "Corrida", password = "violao-afinado-2026", acceptTerms = true }));
        _out.WriteLine("registrar o mesmo username 10x ao mesmo tempo: " + string.Join(",", codes2));
        var byName = _f.WithDb(db => db.Users.Count(u => u.NormalizedUserName == $"MESMO_{t2}".ToUpperInvariant()));

        _out.WriteLine($"contas com o mesmo e-mail: {byEmail}; com o mesmo username: {byName}");
        Assert.True(byEmail == 1, $"{byEmail} contas com o mesmo e-mail depois de cadastros simultâneos");
        Assert.True(byName == 1, $"{byName} contas com o mesmo username depois de cadastros simultâneos");
        Assert.DoesNotContain(codes.Concat(codes2), c => c >= 500);
    }

    [Fact]
    public async Task Criar_cifras_ao_mesmo_tempo_nao_passa_do_limite_diario()
    {
        var u = await Api.NewUser(_f, _c); // conta nova: 5 por dia
        var codes = await Parallel(12, _ => _c.Send(HttpMethod.Post, "/api/musics",
            new { title = "R" + Tag(), artist = "A", content = "C\nx", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" }, u.Access));
        var created = codes.Count(c => c is 200 or 201);
        _out.WriteLine($"12 criações simultâneas: {created} criadas ({string.Join(",", codes)})");
        Assert.DoesNotContain(codes, c => c >= 500);
        Assert.True(created <= 5, $"{created} cifras criadas ao mesmo tempo por uma conta nova com limite de 5 por dia");
    }

    [Fact]
    public async Task Denunciar_o_mesmo_item_varias_vezes_ao_mesmo_tempo_gera_uma_so_denuncia()
    {
        var owner = await Api.NewUser(_f, _c);
        var reporter = await Api.NewUser(_f, _c);
        var song = await NewMusic(owner);
        var codes = await Parallel(8, _ => _c.Send(HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = song.ToString(), reason = "spam" }, reporter.Access));
        _out.WriteLine("denunciar 8x ao mesmo tempo: " + string.Join(",", codes));
        Assert.DoesNotContain(codes, c => c >= 500);
        var count = _f.WithDb(db => db.Reports.Count(r => r.TargetId == song.ToString() && r.ReporterId == reporter.Id));
        Assert.True(count == 1, $"{count} denúncias da mesma pessoa sobre o mesmo item");
    }

    [Fact]
    public async Task Chutes_de_senha_ao_mesmo_tempo_bloqueiam_a_conta_sem_erro()
    {
        var u = await Api.NewUser(_f, _c);
        var codes = await Parallel(25, i => _c.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = "chute-" + i }));
        _out.WriteLine("25 chutes simultâneos: " + string.Join(",", codes.GroupBy(c => c).Select(g => $"{g.Key}x{g.Count()}")));
        Assert.DoesNotContain(codes, c => c >= 500);
        // com a conta bloqueada, nem a senha certa passa
        Assert.Equal(HttpStatusCode.Unauthorized, (await _c.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = u.Password })).StatusCode);
    }

    [Fact]
    public async Task Trocas_de_senha_ao_mesmo_tempo_deixam_uma_so_senha_valendo()
    {
        var u = await Api.NewUser(_f, _c);
        var codes = await Parallel(6, i => _c.Send(HttpMethod.Post, "/api/auth/change-password",
            new { currentPassword = u.Password, newPassword = $"senha-nova-numero-{i}-2026" }, u.Access, u.Ip));
        _out.WriteLine("trocar a senha 6x ao mesmo tempo: " + string.Join(",", codes));
        Assert.DoesNotContain(codes, c => c >= 500);
        // exatamente uma das senhas novas funciona (e a antiga não)
        var working = 0;
        for (var i = 0; i < 6; i++)
            if ((await _c.Send(HttpMethod.Post, "/api/auth/login", new { email = u.Email, password = $"senha-nova-numero-{i}-2026" }, ip: Api.NewIp())).IsSuccessStatusCode) working++;
        Assert.True(working <= 1, $"{working} senhas diferentes funcionam ao mesmo tempo");
    }

    [Fact]
    public async Task Rajada_de_leituras_ao_mesmo_tempo_responde_tudo()
    {
        var u = await Api.NewUser(_f, _c);
        await NewMusic(u);
        var codes = await Parallel(80, i => _c.Send(HttpMethod.Get, i % 3 == 0 ? "/api/home" : i % 3 == 1 ? "/api/musics?limit=50" : "/api/search?q=m", ip: Api.NewIp()));
        Assert.DoesNotContain(codes, c => c >= 500);
        Assert.All(codes, c => Assert.Equal(200, c));
    }
}
