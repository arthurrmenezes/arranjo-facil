using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Tests.Infrastructure;
using Xunit.Abstractions;

namespace ArranjoFacil.API.Tests.Storm;

/// <summary>Cifras, playlists, denúncias, seguidores e imagens: uso normal e abuso.</summary>
[Collection("api")]
public class StormContentTests : StormBase
{
    private readonly ITestOutputHelper _out;

    public StormContentTests(ApiFactory f, ITestOutputHelper o) : base(f) => _out = o;

    private static object Song(string? title = null, string? content = null, string visibility = "public", object? tags = null, string key = "C", string category = "MPB") => new
    {
        title = title ?? "Cifra " + Tag(), artist = "Artista", content = content ?? "C   G\nLetra", originalKey = key, tuning = "E A D G B E", category, visibility, tags = tags ?? new[] { "t" },
    };

    private List<Guid> SeedSongs(string authorId, int n, int contentSize = 200)
    {
        var ids = new List<Guid>();
        F.WithDb(db =>
        {
            for (var i = 0; i < n; i++)
            {
                var id = Guid.NewGuid();
                ids.Add(id);
                db.Musics.Add(new Music { Id = id, Title = $"Semente {i} {Tag()}", Artist = "Semente", Content = new string('a', contentSize), AuthorId = authorId });
            }
            db.SaveChanges();
            return 0;
        });
        return ids;
    }

    // ───────── Limites diários (anti-spam) ─────────

    [Fact]
    public async Task Criar_e_apagar_em_ciclo_nao_burla_o_limite_diario_de_cifras()
    {
        var u = await NewUser(); // conta nova: poucas cifras por dia
        var created = 0;
        var blocked = false;
        for (var i = 0; i < 14 && !blocked; i++)
        {
            var res = await C.Send(HttpMethod.Post, "/api/musics", Song(), u.Access);
            if (res.StatusCode == HttpStatusCode.TooManyRequests) { blocked = true; break; }
            res.EnsureSuccessStatusCode();
            created++;
            var id = (await Json(res)).GetProperty("id").GetGuid();
            (await C.Send(HttpMethod.Delete, $"/api/musics/{id}", token: u.Access)).EnsureSuccessStatusCode(); // apaga logo em seguida
        }
        Assert.True(blocked, $"conta nova criou {created} cifras em sequência apagando cada uma: o limite diário só conta as que ainda existem, então não limita spam");
    }

    [Fact]
    public async Task Criar_e_apagar_em_ciclo_nao_burla_o_limite_diario_de_playlists()
    {
        var u = await NewUser();
        var blocked = false;
        var created = 0;
        for (var i = 0; i < 26 && !blocked; i++)
        {
            var res = await C.Send(HttpMethod.Post, "/api/playlists", new { title = "p" + i, visibility = "public" }, u.Access);
            if (res.StatusCode == HttpStatusCode.TooManyRequests) { blocked = true; break; }
            res.EnsureSuccessStatusCode();
            created++;
            var id = (await Json(res)).GetProperty("id").GetGuid();
            (await C.Send(HttpMethod.Delete, $"/api/playlists/{id}", token: u.Access)).EnsureSuccessStatusCode();
        }
        Assert.True(blocked, $"criou {created} playlists em sequência apagando cada uma sem nunca bater no limite diário");
    }

    [Fact]
    public async Task Limite_diario_de_cifras_funciona_sem_apagar()
    {
        var u = await NewUser();
        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 7; i++) statuses.Add((await C.Send(HttpMethod.Post, "/api/musics", Song(), u.Access)).StatusCode);
        Assert.Equal(5, statuses.Count(s => s == HttpStatusCode.OK || s == HttpStatusCode.Created));
        Assert.Equal(2, statuses.Count(s => s == HttpStatusCode.TooManyRequests));
    }

    [Fact]
    public async Task Rajada_de_escritas_e_limitada_por_usuario_e_nao_derruba_a_api()
    {
        var u = await NewUser();
        var seeds = SeedSongs(u.Id, 1);
        var codes = new List<int>();
        for (var i = 0; i < 45; i++)
            codes.Add((int)(await C.Send(HttpMethod.Post, $"/api/musics/{seeds[0]}/favorite", token: u.Access)).StatusCode);
        Assert.Contains(429, codes);
        Assert.DoesNotContain(codes, c => c >= 500);
        // outro usuário não é afetado pelo limite do primeiro
        var other = await NewUser();
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Post, $"/api/musics/{seeds[0]}/favorite", token: other.Access)).StatusCode);
    }

    // ───────── Visualizações ─────────

    [Fact(Skip = "ACHADO S25: 40 visualizações do mesmo IP só trocando o user-agent")]
    public async Task Visualizacoes_nao_inflam_trocando_o_user_agent()
    {
        var author = await NewUser();
        var id = await NewMusic(author);
        var ip = Api.NewIp();
        for (var i = 0; i < 40; i++)
        {
            var req = Api.Req(HttpMethod.Get, $"/api/musics/{id}", ip: ip);
            req.Headers.UserAgent.ParseAdd($"Mozilla/5.0 (X11; Variante {i}) Gecko/20100101 Navegador{i}");
            (await C.SendAsync(req)).EnsureSuccessStatusCode();
        }
        var views = (await Json(await C.Send(HttpMethod.Get, $"/api/musics/{id}"))).GetProperty("views").GetInt32();
        Assert.True(views <= 3, $"o mesmo IP gerou {views} visualizações só trocando o texto do user-agent (dá para inflar o ranking)");
    }

    [Fact]
    public async Task Autor_e_robos_nao_contam_visualizacao_e_a_mesma_pessoa_conta_uma_vez()
    {
        var author = await NewUser();
        var id = await NewMusic(author);
        for (var i = 0; i < 5; i++) await C.Send(HttpMethod.Get, $"/api/musics/{id}", token: author.Access);
        var ip = Api.NewIp();
        for (var i = 0; i < 5; i++)
        {
            var req = Api.Req(HttpMethod.Get, $"/api/musics/{id}", ip: ip);
            req.Headers.UserAgent.ParseAdd("Mozilla/5.0 Mesmo Navegador");
            await C.SendAsync(req);
        }
        var bot = Api.Req(HttpMethod.Get, $"/api/musics/{id}");
        bot.Headers.UserAgent.ParseAdd("Googlebot/2.1");
        await C.SendAsync(bot);
        Assert.Equal(1, (await Json(await C.Send(HttpMethod.Get, $"/api/musics/{id}"))).GetProperty("views").GetInt32());
    }

    // ───────── Cifras: campos e limites ─────────

    [Theory(Skip = "ACHADO B15: valor desconhecido de visibilidade vira público")]
    [InlineData("PRIVATE"), InlineData("Private"), InlineData(" private"), InlineData("privada"), InlineData("hidden"), InlineData("0"), InlineData("")]
    public async Task Visibilidade_estranha_nao_vira_publica_por_acidente(string visibility)
    {
        var u = await NewUser();
        var res = await C.Send(HttpMethod.Post, "/api/musics", Song(visibility: visibility), u.Access);
        if (res.StatusCode == HttpStatusCode.BadRequest) return; // recusar é seguro
        res.EnsureSuccessStatusCode();
        var vis = (await Json(res)).GetProperty("visibility").GetString();
        Assert.True(vis == "private", $"visibilidade \"{visibility}\" virou \"{vis}\": valor desconhecido deveria ser recusado ou ficar privado, nunca público");
    }

    [Fact]
    public async Task Cifra_valida_ate_o_limite_e_invalida_acima_dele()
    {
        var u = await NewUser();
        Assert.True((await C.Send(HttpMethod.Post, "/api/musics", Song(content: new string('a', 50_000)), u.Access)).IsSuccessStatusCode);
        var bad = new (string what, object body)[]
        {
            ("conteúdo 50001", Song(content: new string('a', 50_001))),
            ("título 201", Song(title: new string('t', 201))),
            ("título vazio", Song(title: "")),
            ("título só espaços", Song(title: "   ")),
            ("conteúdo vazio", Song(content: "")),
            ("tom com 9 letras", Song(key: "ABCDEFGHI")),
            ("categoria com 51", Song(category: new string('c', 51))),
        };
        foreach (var (what, body) in bad)
        {
            var res = await C.Send(HttpMethod.Post, "/api/musics", body, u.Access);
            Assert.True(res.StatusCode == HttpStatusCode.BadRequest || res.StatusCode == HttpStatusCode.TooManyRequests, $"{what}: respondeu {(int)res.StatusCode}");
        }
    }

    [Fact]
    public async Task Tags_em_excesso_ou_gigantes_sao_cortadas_sem_erro()
    {
        var u = await NewUser();
        var tags = Enumerable.Range(0, 5000).Select(i => "tag" + i).Concat(new[] { new string('x', 41), "  ", "<script>alert(1)</script>" }).ToArray();
        var res = await C.Send(HttpMethod.Post, "/api/musics", Song(tags: tags), u.Access);
        res.EnsureSuccessStatusCode();
        var saved = (await Json(res)).GetProperty("tags").EnumerateArray().Select(x => x.GetString()!).ToList();
        Assert.True(saved.Count <= 15, $"guardou {saved.Count} tags");
        Assert.DoesNotContain(saved, t => t.Length > 40);
    }

    [Fact]
    public async Task Texto_hostil_e_guardado_como_texto_e_devolvido_como_json_seguro()
    {
        var u = await NewUser();
        var evil = "</script><img src=x onerror=alert(1)>\"'`${7*7}{{7*7}}<svg/onload=alert(1)>";
        var id = await NewMusic(u, title: evil, content: "C\n" + evil, artist: evil);
        var res = await C.Send(HttpMethod.Get, $"/api/musics/{id}");
        Assert.Equal("application/json", res.Content.Headers.ContentType!.MediaType);
        Assert.Equal("nosniff", res.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Contains("default-src 'none'", res.Headers.GetValues("Content-Security-Policy").Single());
        var json = await Json(res);
        Assert.Equal(evil, json.GetProperty("title").GetString()); // guardado exatamente como veio, sem "limpeza" nem execução
        // a página de compartilhamento (HTML) escapa tudo
        var share = await (await C.Send(HttpMethod.Get, $"/api/share/musics/{id}")).Content.ReadAsStringAsync();
        Assert.DoesNotContain("<img src=x", share);
        Assert.DoesNotContain("<svg/onload", share);
    }

    [Fact]
    public async Task Busca_com_caracteres_de_controle_e_curingas_nao_quebra()
    {
        var u = await NewUser();
        await NewMusic(u, title: "100% verdade_absoluta");
        foreach (var q in new[] { "%", "_", "%%%%", "\\", "'", "\"", "';--", "\0", "\u0001\u0002", "𝒳", "\ud83c", new string('a', 5000), "a b  c   d", "%00", "../../etc/passwd", "${jndi:ldap://x}" })
        {
            var a = await C.Send(HttpMethod.Get, "/api/search?q=" + Uri.EscapeDataString(q));
            var b = await C.Send(HttpMethod.Get, "/api/musics?search=" + Uri.EscapeDataString(q));
            Assert.True((int)a.StatusCode < 500, $"/api/search?q={q.Replace("\0", "\\0")} -> {(int)a.StatusCode}");
            Assert.True((int)b.StatusCode < 500, $"/api/musics?search={q.Replace("\0", "\\0")} -> {(int)b.StatusCode}");
        }
    }

    [Theory]
    [InlineData("limit=-1"), InlineData("limit=0"), InlineData("limit=999999999"), InlineData("limit=abc"), InlineData("page=-1"), InlineData("page=0"),
     InlineData("page=2147483647&limit=200"), InlineData("page=2147483647"), InlineData("page=99999999999"), InlineData("sort=';drop table x"), InlineData("category=%00"),
     InlineData("filter=xyz"), InlineData("authorId=not-a-guid"), InlineData("authorId=%00"), InlineData("limit=10&limit=20"), InlineData("limit[]=5"), InlineData("search=a&search=b")]
    public async Task Parametros_de_listagem_malucos_nao_geram_500(string query)
    {
        foreach (var path in new[] { "/api/musics", "/api/playlists", "/api/users", "/api/musics/top", "/api/home" })
        {
            try
            {
                var res = await C.Send(HttpMethod.Get, $"{path}?{query}");
                Assert.True((int)res.StatusCode < 500, $"GET {path}?{query} -> {(int)res.StatusCode}");
            }
            catch (Exception ex) when (ex is not Xunit.Sdk.XunitException)
            {
                Assert.Fail($"GET {path}?{query} -> erro não tratado: {ex.GetBaseException().Message}");
            }
        }
    }

    [Theory]
    [InlineData("page=-5&limit=10"), InlineData("page=2147483647&limit=2147483647"), InlineData("limit=-1"), InlineData("limit=abc")]
    public async Task Paginacao_maluca_em_seguidores_nao_gera_500(string query)
    {
        var u = await NewUser();
        foreach (var kind in new[] { "followers", "following" })
        {
            try
            {
                var res = await C.Send(HttpMethod.Get, $"/api/users/{u.Id}/{kind}?{query}");
                Assert.True((int)res.StatusCode < 500, $"/{kind}?{query} -> {(int)res.StatusCode}");
            }
            catch (Exception ex) when (ex is not Xunit.Sdk.XunitException)
            {
                Assert.Fail($"/{kind}?{query} -> erro não tratado: {ex.GetBaseException().Message}");
            }
        }
    }

    // ───────── Playlists ─────────

    [Fact]
    public async Task Reordenar_com_ids_repetidos_ou_estranhos_nao_gera_500()
    {
        var u = await NewUser();
        var song = await NewMusic(u);
        var pl = await NewPlaylist(u);
        (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{song}", token: u.Access)).EnsureSuccessStatusCode();
        var bodies = new object[]
        {
            new { musicIds = new[] { song, song } },
            new { musicIds = new[] { song, Guid.NewGuid(), song } },
            new { musicIds = Array.Empty<Guid>() },
            new { musicIds = (Guid[]?)null },
            new { musicIds = Enumerable.Repeat(song, 5000).ToArray() },
        };
        var broken = new List<string>();
        foreach (var body in bodies)
        {
            try
            {
                var res = await C.Send(HttpMethod.Put, $"/api/playlists/{pl}/order", body, u.Access);
                if ((int)res.StatusCode >= 500) broken.Add($"{(int)res.StatusCode}");
            }
            catch (Exception ex) { broken.Add(ex.GetBaseException().GetType().Name + ": " + ex.GetBaseException().Message[..Math.Min(80, ex.GetBaseException().Message.Length)]); }
        }
        Assert.True(broken.Count == 0, "PUT /order com ids repetidos/estranhos: " + string.Join(" | ", broken));
    }

    [Fact(Skip = "ACHADO B15: o tom na playlist aceita qualquer texto")]
    public async Task Tom_da_musica_na_playlist_so_aceita_tons_validos()
    {
        var u = await NewUser();
        var song = await NewMusic(u);
        var pl = await NewPlaylist(u);
        (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{song}", token: u.Access)).EnsureSuccessStatusCode();
        var accepted = new List<string>();
        foreach (var key in new[] { "<b>", "Z#", "H", "C#m7b5/E", "javascript:1", "';--", "🎸" })
        {
            var res = await C.Send(HttpMethod.Put, $"/api/playlists/{pl}/musics/{song}/key", new { key }, u.Access);
            NotServerError(res, $"tom \"{key}\"");
            if (res.IsSuccessStatusCode) accepted.Add(key);
        }
        Assert.True(accepted.Count == 0, "tons sem sentido aceitos e guardados: " + string.Join(", ", accepted));
    }

    [Fact(Skip = "ACHADO B16: playlist sem limite de músicas")]
    public async Task Playlist_tem_limite_de_musicas()
    {
        var u = await NewUser();
        var pl = await NewPlaylist(u);
        var seeds = SeedSongs(u.Id, 601);
        F.WithDb(db =>
        {
            for (var i = 0; i < 600; i++) db.PlaylistTracks.Add(new PlaylistTrack { PlaylistId = pl, MusicId = seeds[i], Position = i, AddedAt = DateTime.UtcNow });
            db.SaveChanges();
            return 0;
        });
        var res = await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{seeds[600]}", token: u.Access);
        Assert.False(res.IsSuccessStatusCode, "a 601ª música foi aceita: não existe limite de músicas por playlist (cada leitura devolve o texto de todas)");
    }

    [Fact]
    public async Task Playlist_gigante_nao_derruba_nem_demora_demais_informativo()
    {
        var u = await NewUser();
        var pl = await NewPlaylist(u);
        var seeds = SeedSongs(u.Id, 300, contentSize: 20_000);
        F.WithDb(db =>
        {
            for (var i = 0; i < 300; i++) db.PlaylistTracks.Add(new PlaylistTrack { PlaylistId = pl, MusicId = seeds[i], Position = i, AddedAt = DateTime.UtcNow });
            db.SaveChanges();
            return 0;
        });
        var sw = System.Diagnostics.Stopwatch.StartNew();
        var res = await C.Send(HttpMethod.Get, $"/api/playlists/{pl}");
        var bytes = (await res.Content.ReadAsByteArrayAsync()).Length;
        sw.Stop();
        _out.WriteLine($"playlist com 300 músicas de 20 KB: {bytes / 1024 / 1024.0:F1} MB em {sw.ElapsedMilliseconds} ms");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    [Fact]
    public async Task Favoritar_duas_vezes_desfaz_e_o_contador_acompanha()
    {
        var owner = await NewUser();
        var fan = await NewUser();
        var song = await NewMusic(owner);
        for (var i = 0; i < 5; i++)
        {
            var r = await Json(await C.Send(HttpMethod.Post, $"/api/musics/{song}/favorite", token: fan.Access));
            Assert.Equal(i % 2 == 0, r.GetProperty("isFavorited").GetBoolean());
            Assert.Equal(i % 2 == 0 ? 1 : 0, r.GetProperty("favoritesCount").GetInt32());
        }
        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Post, $"/api/musics/{Guid.NewGuid()}/favorite", token: fan.Access)).StatusCode);
    }

    // ───────── Denúncias ─────────

    [Fact]
    public async Task Denuncia_recusa_alvo_inexistente_proprio_tipo_ou_motivo_invalidos()
    {
        var owner = await NewUser();
        var reporter = await NewUser();
        var song = await NewMusic(owner);
        async Task<HttpStatusCode> Report(object body, TestUser by) => (await C.Send(HttpMethod.Post, "/api/reports", body, by.Access)).StatusCode;

        Assert.Equal(HttpStatusCode.OK, await Report(new { targetType = "music", targetId = song.ToString(), reason = "spam" }, reporter));
        Assert.Equal(HttpStatusCode.BadRequest, await Report(new { targetType = "music", targetId = song.ToString(), reason = "spam" }, owner)); // contra si mesmo
        Assert.Equal(HttpStatusCode.NotFound, await Report(new { targetType = "music", targetId = Guid.NewGuid().ToString(), reason = "spam" }, reporter));
        Assert.Equal(HttpStatusCode.NotFound, await Report(new { targetType = "music", targetId = "nao-e-guid", reason = "spam" }, reporter));
        Assert.Equal(HttpStatusCode.NotFound, await Report(new { targetType = "user", targetId = "nao-existe", reason = "spam" }, reporter));
        Assert.Equal(HttpStatusCode.BadRequest, await Report(new { targetType = "banana", targetId = song.ToString(), reason = "spam" }, reporter));
        Assert.Equal(HttpStatusCode.BadRequest, await Report(new { targetType = "music", targetId = song.ToString(), reason = "porque sim" }, reporter));
        Assert.True((int)(await Report(new { targetType = "music", targetId = song.ToString(), reason = "spam", details = new string('d', 1001) }, reporter)) is 400);
        // a mesma pessoa denunciar de novo não cria outra denúncia
        await Report(new { targetType = "music", targetId = song.ToString(), reason = "outro" }, reporter);
        F.WithDb(db => { Assert.Equal(1, db.Reports.Count(r => r.TargetId == song.ToString() && r.ReporterId == reporter.Id)); return 0; });
    }

    [Fact]
    public async Task Limite_diario_de_denuncias_por_pessoa()
    {
        var reporter = await NewUser();
        var author = await NewUser();
        var seeds = SeedSongs(author.Id, 25);
        var codes = new List<int>();
        foreach (var s in seeds)
            codes.Add((int)(await C.Send(HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = s.ToString(), reason = "spam" }, reporter.Access)).StatusCode);
        Assert.Contains(429, codes);
        Assert.DoesNotContain(codes, c => c >= 500);
    }

    [Fact]
    public async Task Tres_contas_novas_nao_escondem_cifra_mas_tres_contas_antigas_sim_e_o_admin_desfaz()
    {
        var owner = await NewUser();
        var song = await NewMusic(owner);
        var fresh = new[] { await NewUser(), await NewUser(), await NewUser() };
        foreach (var r in fresh) await C.Send(HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = song.ToString(), reason = "spam" }, r.Access);
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/musics/{song}")).StatusCode); // continua visível

        var trusted = new[] { await NewUser(), await NewUser(), await NewUser() };
        foreach (var r in trusted) Backdate(r.Id, 10);
        foreach (var r in trusted) await C.Send(HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = song.ToString(), reason = "spam" }, r.Access);
        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Get, $"/api/musics/{song}")).StatusCode); // ocultada para o público
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/musics/{song}", token: owner.Access)).StatusCode); // o dono ainda vê

        // o dono não consegue reexibir editando
        await C.Send(HttpMethod.Put, $"/api/musics/{song}", Song(title: "editada", visibility: "public"), owner.Access);
        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Get, $"/api/musics/{song}")).StatusCode);

        // o admin dispensa a denúncia: volta a aparecer
        var admin = await NewAdmin();
        var reports = await Json(await C.Send(HttpMethod.Get, "/api/admin/reports?status=open", token: admin.Access));
        var items = reports.ValueKind == JsonValueKind.Array ? reports : reports.GetProperty("items");
        var reportId = items.EnumerateArray().First(x => x.GetProperty("targetId").GetString() == song.ToString()).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.NoContent, (await C.Send(HttpMethod.Post, $"/api/admin/reports/{reportId}/resolve", new { action = "dismiss" }, admin.Access)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/musics/{song}")).StatusCode);
    }

    // ───────── Seguidores ─────────

    [Fact]
    public async Task Seguir_a_si_mesmo_ou_quem_nao_existe_e_negado_e_seguir_duas_vezes_desfaz()
    {
        var a = await NewUser();
        var b = await NewUser();
        Assert.Equal(HttpStatusCode.BadRequest, (await C.Send(HttpMethod.Post, $"/api/users/{a.Id}/follow", token: a.Access)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Post, $"/api/users/{Guid.NewGuid()}/follow", token: a.Access)).StatusCode);
        Assert.True((await Json(await C.Send(HttpMethod.Post, $"/api/users/{b.Id}/follow", token: a.Access))).GetProperty("isFollowing").GetBoolean());
        Assert.Equal(1, (await Json(await C.Send(HttpMethod.Get, $"/api/users/{b.Id}"))).GetProperty("followers").GetInt32());
        Assert.False((await Json(await C.Send(HttpMethod.Post, $"/api/users/{b.Id}/follow", token: a.Access))).GetProperty("isFollowing").GetBoolean());
        Assert.Equal(0, (await Json(await C.Send(HttpMethod.Get, $"/api/users/{b.Id}"))).GetProperty("followers").GetInt32());
    }

    // ───────── Imagens (foto e capa) ─────────

    private static byte[] Png(int w, int h) =>
        new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, (byte)'I', (byte)'H', (byte)'D', (byte)'R',
            0, 0, (byte)(w >> 8), (byte)w, 0, 0, (byte)(h >> 8), (byte)h, 8, 6, 0, 0, 0 }.Concat(new byte[64]).ToArray();

    private async Task<string> Upload(TestUser u, string kind = "avatar")
    {
        var req = Api.Req(HttpMethod.Post, "/api/images", token: u.Access);
        req.Content = new MultipartFormDataContent { { new ByteArrayContent(Png(128, 128)), "file", "foto.png" }, { new StringContent(kind), "kind" } };
        var res = await C.SendAsync(req);
        res.EnsureSuccessStatusCode();
        return (await Json(res)).GetProperty("url").GetString()!;
    }

    [Fact]
    public async Task Foto_e_capa_so_aceitam_imagem_enviada_pela_propria_pessoa()
    {
        var a = await NewUser();
        var b = await NewUser();
        var aPhoto = await Upload(a);
        var evil = new[]
        {
            aPhoto, // imagem de outra pessoa
            "javascript:alert(1)", "http://evil.example/x.png", "https://evil.example/x.png", "//evil.example/x.png",
            "data:image/png;base64,iVBORw0KGgo=", "/api/images/" + Guid.NewGuid(), "/api/images/../../etc/passwd", "file:///etc/passwd",
            "https://lh3.googleusercontent.com.evil.example/x", "https://lh3.googleusercontent.com@evil.example/x",
        };
        foreach (var url in evil)
        {
            var asAvatar = await C.Send(HttpMethod.Put, $"/api/users/{b.Id}", new { name = "B", avatar = url }, b.Access);
            Assert.True(asAvatar.StatusCode == HttpStatusCode.BadRequest, $"avatar \"{url}\" -> {(int)asAvatar.StatusCode}");
            var asCover = await C.Send(HttpMethod.Post, "/api/playlists", new { title = "cap", visibility = "public", cover = url }, b.Access);
            Assert.True(asCover.StatusCode == HttpStatusCode.BadRequest, $"capa \"{url}\" -> {(int)asCover.StatusCode}");
        }
        // a própria imagem funciona
        var mine = await Upload(b);
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Put, $"/api/users/{b.Id}", new { name = "B", avatar = mine }, b.Access)).StatusCode);
    }

    [Fact]
    public async Task Upload_aceita_so_imagem_pequena_e_valida()
    {
        var u = await NewUser();
        async Task<HttpStatusCode> Post(byte[] bytes, string name, string kind = "avatar")
        {
            var req = Api.Req(HttpMethod.Post, "/api/images", token: u.Access);
            req.Content = new MultipartFormDataContent { { new ByteArrayContent(bytes), "file", name }, { new StringContent(kind), "kind" } };
            return (await C.SendAsync(req)).StatusCode;
        }
        Assert.Equal(HttpStatusCode.BadRequest, await Post(System.Text.Encoding.UTF8.GetBytes("<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>"), "x.svg"));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(System.Text.Encoding.UTF8.GetBytes("<html><script>alert(1)</script></html>"), "x.png"));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(new byte[0], "vazio.png"));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(Png(5000, 5000), "gigante.png")); // "bomba" de dimensões
        Assert.Equal(HttpStatusCode.BadRequest, await Post(Png(128, 128), "x.png", "cinema"));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(Png(128, 128).Concat(new byte[1_200_000]).ToArray(), "grande.png")); // acima de 1 MB
        // um PNG com HTML escondido no fim é servido como imagem e com nosniff
        var polyglot = Png(128, 128).Concat(System.Text.Encoding.UTF8.GetBytes("<script>alert(1)</script>")).ToArray();
        var req = Api.Req(HttpMethod.Post, "/api/images", token: u.Access);
        req.Content = new MultipartFormDataContent { { new ByteArrayContent(polyglot), "file", "p.html" }, { new StringContent("avatar"), "kind" } };
        var up = await C.SendAsync(req);
        if (up.IsSuccessStatusCode)
        {
            var url = (await Json(up)).GetProperty("url").GetString()!;
            var get = await C.Send(HttpMethod.Get, url);
            Assert.Equal("image/png", get.Content.Headers.ContentType!.MediaType);
            Assert.Equal("nosniff", get.Headers.GetValues("X-Content-Type-Options").Single());
        }
    }

    [Fact]
    public async Task Excluir_a_conta_pelo_painel_tambem_apaga_as_fotos_da_pessoa()
    {
        var admin = await NewAdmin();
        var victim = await NewUser();
        var photo = await Upload(victim);
        (await C.Send(HttpMethod.Put, $"/api/users/{victim.Id}", new { name = "V", avatar = photo }, victim.Access)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, photo)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await C.Send(HttpMethod.Delete, $"/api/admin/users/{victim.Id}", token: admin.Access)).StatusCode);
        Assert.True((await C.Send(HttpMethod.Get, photo)).StatusCode == HttpStatusCode.NotFound,
            "a foto de uma conta excluída pelo admin continua acessível pelo link (a exclusão pelo painel não apaga as imagens, ao contrário da exclusão pela própria pessoa)");
    }
}
