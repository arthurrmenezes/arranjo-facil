using System.Net;
using System.Text.Json;
using ArranjoFacil.API.Services;
using ArranjoFacil.API.Tests.Infrastructure;
using ArranjoFacil.API.Tests.Storm;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;

namespace ArranjoFacil.API.Tests;

/// <summary>
/// Regressão das correções S21 (detalhes privados em listas públicas), S25 (visualizações infladas),
/// B14 (token de conta excluída) e B15 (validações frouxas de visibilidade, tom e e-mail).
/// </summary>
[Collection("api")]
public class ContentRulesTests : StormBase
{
    public ContentRulesTests(ApiFactory f) : base(f) { }

    private static object Song(string visibility) =>
        new { title = "Cifra " + Tag(), artist = "Artista", content = "C   G\nLetra " + Tag(), originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility };

    // ───────── B15: regras puras ─────────

    [Theory]
    [InlineData("public", "public")]
    [InlineData("private", "private")]
    [InlineData("Public", "public")]
    [InlineData(" PRIVATE ", "private")]
    [InlineData("privada", null)]
    [InlineData("hidden", null)]
    [InlineData("0", null)]
    [InlineData("", null)]
    [InlineData("   ", null)]
    [InlineData(null, null)]
    public void Visibilidade_so_aceita_public_ou_private(string? entrada, string? esperado) =>
        Assert.Equal(esperado, ContentRules.NormalizeVisibility(entrada));

    [Theory]
    [InlineData("C"), InlineData("F#"), InlineData("Bb"), InlineData("Gb"), InlineData("D#")]
    [InlineData("Am"), InlineData("C#m"), InlineData("Ebm"), InlineData("Bbm"), InlineData("  Am  ")]
    [InlineData(""), InlineData("   "), InlineData(null)] // vazio = voltar ao tom original
    public void Tons_de_verdade_sao_aceitos(string? tom) => Assert.True(ContentRules.IsValidKey(tom));

    [Theory]
    [InlineData("<b>"), InlineData("Z#"), InlineData("H"), InlineData("C#m7b5/E"), InlineData("javascript:1")]
    [InlineData("';--"), InlineData("🎸"), InlineData("m"), InlineData("AM"), InlineData("Cmaj7")]
    public void Tons_sem_sentido_sao_recusados(string tom) => Assert.False(ContentRules.IsValidKey(tom));

    [Theory]
    [InlineData("ana@exemplo.com"), InlineData("ana.silva+tag@exemplo.com.br"), InlineData("a@b.co"), InlineData("  ana@exemplo.com  ")]
    public void Emails_de_verdade_sao_aceitos(string email) => Assert.True(ContentRules.IsValidEmail(email));

    [Theory]
    [InlineData("a b@c.com"), InlineData("ana@exemplo .com"), InlineData("ana@localhost"), InlineData("ana@"), InlineData("@exemplo.com")]
    [InlineData("ana@exemplo..com"), InlineData("ana@.com"), InlineData("ana@exemplo."), InlineData("ana@@exemplo.com")]
    [InlineData("Ana <ana@exemplo.com>"), InlineData("ana@exemplo.com, bia@exemplo.com"), InlineData("a@b"), InlineData(""), InlineData("   "), InlineData(null)]
    public void Emails_malformados_sao_recusados(string? email) => Assert.False(ContentRules.IsValidEmail(email));

    [Fact]
    public void Email_gigante_e_recusado() =>
        Assert.False(ContentRules.IsValidEmail(new string('a', 250) + "@exemplo.com"));

    // ───────── B15: pela API ─────────

    [Theory]
    [InlineData("PRIVADA"), InlineData("hidden"), InlineData("0"), InlineData("")]
    public async Task Editar_cifra_com_visibilidade_invalida_e_recusado_e_ela_continua_privada(string visibility)
    {
        var u = await NewUser();
        var id = await NewMusic(u, "private");
        Assert.Equal(HttpStatusCode.BadRequest, (await C.Send(HttpMethod.Put, $"/api/musics/{id}", Song(visibility), u.Access)).StatusCode);
        Assert.Equal("private", (await Json(await C.Send(HttpMethod.Get, $"/api/musics/{id}", token: u.Access))).GetProperty("visibility").GetString());
    }

    [Fact]
    public async Task Visibilidade_com_maiusculas_e_espacos_vale_e_e_guardada_normalizada()
    {
        var u = await NewUser();
        var music = await C.Send(HttpMethod.Post, "/api/musics", Song(" Private "), u.Access);
        music.EnsureSuccessStatusCode();
        Assert.Equal("private", (await Json(music)).GetProperty("visibility").GetString());

        var playlist = await C.Send(HttpMethod.Post, "/api/playlists", new { title = "Minha", description = "d", visibility = "PRIVATE" }, u.Access);
        playlist.EnsureSuccessStatusCode();
        Assert.Equal("private", (await Json(playlist)).GetProperty("visibility").GetString());
    }

    [Fact]
    public async Task Sem_informar_a_visibilidade_a_cifra_continua_publica_como_sempre()
    {
        var u = await NewUser();
        var res = await C.Send(HttpMethod.Post, "/api/musics",
            new { title = "Sem campo " + Tag(), artist = "A", content = "C\nx", originalKey = "C", tuning = "E A D G B E", category = "MPB" }, u.Access);
        res.EnsureSuccessStatusCode();
        Assert.Equal("public", (await Json(res)).GetProperty("visibility").GetString());
    }

    [Theory]
    [InlineData("PRIVADA"), InlineData("hidden"), InlineData("0")]
    public async Task Playlist_com_visibilidade_invalida_e_recusada_ao_criar_e_ao_editar(string visibility)
    {
        var u = await NewUser();
        Assert.Equal(HttpStatusCode.BadRequest,
            (await C.Send(HttpMethod.Post, "/api/playlists", new { title = "p", description = "d", visibility }, u.Access)).StatusCode);

        var pl = await NewPlaylist(u, "private");
        Assert.Equal(HttpStatusCode.BadRequest,
            (await C.Send(HttpMethod.Put, $"/api/playlists/{pl}", new { title = "p2", description = "d", visibility }, u.Access)).StatusCode);
        Assert.Equal("private", (await Json(await C.Send(HttpMethod.Get, $"/api/playlists/{pl}", token: u.Access))).GetProperty("visibility").GetString());
    }

    [Fact]
    public async Task Painel_de_admin_tambem_recusa_visibilidade_invalida()
    {
        var admin = await NewAdmin();
        var author = await NewUser();
        var music = await NewMusic(author, "private");
        var pl = await NewPlaylist(author, "private");

        var body = new { title = "Do admin", artist = "A", content = "C\nx", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "publica", tags = Array.Empty<string>() };
        Assert.Equal(HttpStatusCode.BadRequest, (await C.Send(HttpMethod.Post, "/api/admin/musics", body, admin.Access)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await C.Send(HttpMethod.Put, $"/api/admin/musics/{music}", body, admin.Access)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await C.Send(HttpMethod.Put, $"/api/admin/playlists/{pl}", new { title = "x", description = "d", visibility = "publica" }, admin.Access)).StatusCode);

        // nada virou público por engano
        Assert.Equal("private", (await Json(await C.Send(HttpMethod.Get, $"/api/musics/{music}", token: author.Access))).GetProperty("visibility").GetString());
        Assert.Equal("private", (await Json(await C.Send(HttpMethod.Get, $"/api/playlists/{pl}", token: author.Access))).GetProperty("visibility").GetString());
    }

    [Fact]
    public async Task Tom_na_playlist_aceita_os_tons_da_interface_e_o_vazio_que_volta_ao_original()
    {
        var u = await NewUser();
        var song = await NewMusic(u);
        var pl = await NewPlaylist(u);
        (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{song}", token: u.Access)).EnsureSuccessStatusCode();

        // exatamente os tons que o seletor oferece (src/lib/constants.ts)
        var tons = new[] { "C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B", "Cm", "C#m", "Dm", "Ebm", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "Bbm", "Bm" };
        foreach (var key in tons)
        {
            var res = await C.Send(HttpMethod.Put, $"/api/playlists/{pl}/musics/{song}/key", new { key }, u.Access);
            Assert.True(res.IsSuccessStatusCode, $"o tom {key} do seletor foi recusado: {(int)res.StatusCode}");
        }
        var voltar = await C.Send(HttpMethod.Put, $"/api/playlists/{pl}/musics/{song}/key", new { key = (string?)null }, u.Access);
        Assert.True(voltar.IsSuccessStatusCode);
    }

    [Theory]
    [InlineData("a b@c.com"), InlineData("usuario@localhost"), InlineData("a@b..com"), InlineData("Ana <ana@exemplo.com>")]
    public async Task Cadastro_recusa_email_malformado(string email)
    {
        var res = await C.Send(HttpMethod.Post, "/api/auth/register",
            new { username = "u_" + Tag(), email, name = "Teste", password = "violao-afinado-2026", acceptTerms = true });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    // ───────── B14: token de conta excluída ─────────

    [Fact]
    public async Task Escrita_com_token_de_conta_excluida_recebe_401_e_nada_e_criado()
    {
        var u = await NewUser();
        var other = await NewUser();
        var alvo = await NewMusic(other);
        Assert.Equal(HttpStatusCode.NoContent, (await C.Send(HttpMethod.Delete, $"/api/users/{u.Id}", token: u.Access)).StatusCode);

        var playlist = await C.Send(HttpMethod.Post, "/api/playlists", new { title = "fantasma", description = "d", visibility = "public" }, u.Access);
        var report = await C.Send(HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = alvo.ToString(), reason = "spam" }, u.Access);
        Assert.Equal(HttpStatusCode.Unauthorized, playlist.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, report.StatusCode);
        F.WithDb(db =>
        {
            Assert.False(db.Playlists.Any(p => p.AuthorId == u.Id));
            Assert.False(db.Reports.Any(r => r.ReporterId == u.Id));
            return 0;
        });
    }

    [Fact]
    public async Task Conta_existente_continua_escrevendo_normalmente()
    {
        var u = await NewUser();
        Assert.True((await C.Send(HttpMethod.Post, "/api/playlists", new { title = "ok", description = "d", visibility = "public" }, u.Access)).IsSuccessStatusCode);
    }

    // ───────── S21: listas mostram só o que quem olha pode ver ─────────

    [Fact]
    public async Task Dono_ve_todas_as_suas_musicas_na_listagem_visitante_so_as_publicas_e_admin_tudo()
    {
        var o = await NewUser();
        var viewer = await NewUser();
        var admin = await NewAdmin();
        var pl = await NewPlaylist(o);
        var pub = await NewMusic(o);
        var priv = await NewMusic(o, "private");
        foreach (var m in new[] { pub, priv }) (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{m}", token: o.Access)).EnsureSuccessStatusCode();

        async Task<(int count, List<Guid> ids)> Listed(string? token)
        {
            var list = await Json(await C.Send(HttpMethod.Get, $"/api/playlists?authorId={o.Id}&limit=50", token: token));
            var p = list.EnumerateArray().Single(x => x.GetProperty("id").GetGuid() == pl);
            return (p.GetProperty("musicsCount").GetInt32(), p.GetProperty("musicIds").EnumerateArray().Select(x => x.GetGuid()).ToList());
        }

        var dono = await Listed(o.Access);
        Assert.Equal(2, dono.count);
        Assert.Equal(new[] { pub, priv }, dono.ids); // na ordem da playlist

        var adm = await Listed(admin.Access);
        Assert.Equal(2, adm.count);

        foreach (var token in new string?[] { viewer.Access, null })
        {
            var visto = await Listed(token);
            Assert.Equal(1, visto.count);
            Assert.Equal(new[] { pub }, visto.ids);
        }
    }

    [Fact]
    public async Task Listagem_e_detalhe_mostram_a_mesma_contagem_para_cada_pessoa()
    {
        var o = await NewUser();
        var viewer = await NewUser();
        var pl = await NewPlaylist(o);
        var oculta = await NewMusic(o);
        var privada = await NewMusic(o, "private");
        var aberta = await NewMusic(o);
        F.WithDb(db => { db.Musics.Single(m => m.Id == oculta).IsHidden = true; db.SaveChanges(); return 0; });
        foreach (var m in new[] { oculta, privada, aberta }) (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{m}", token: o.Access)).EnsureSuccessStatusCode();

        foreach (var token in new[] { o.Access, viewer.Access })
        {
            var detail = await Json(await C.Send(HttpMethod.Get, $"/api/playlists/{pl}", token: token));
            var list = await Json(await C.Send(HttpMethod.Get, $"/api/playlists?authorId={o.Id}&limit=50", token: token));
            var inList = list.EnumerateArray().Single(p => p.GetProperty("id").GetGuid() == pl);
            Assert.Equal(detail.GetProperty("musicsCount").GetInt32(), inList.GetProperty("musicsCount").GetInt32());
            Assert.Equal(detail.GetProperty("musicIds").ToString(), inList.GetProperty("musicIds").ToString());
        }
    }

    [Fact]
    public async Task Home_so_mostra_o_que_e_publico_mesmo_quando_o_dono_pede_primeiro()
    {
        var o = await NewUser();
        var pl = await NewPlaylist(o);
        var pub = await NewMusic(o);
        var priv = await NewMusic(o, "private");
        foreach (var m in new[] { pub, priv }) (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{m}", token: o.Access)).EnsureSuccessStatusCode();
        F.WithDb(db => { db.Playlists.Single(p => p.Id == pl).Likes = 1_000_000; db.SaveChanges(); return 0; }); // vai para o topo da home
        await F.WithScope(sp => { sp.GetRequiredService<IMemoryCache>().Remove("home"); return Task.CompletedTask; });

        // o dono pede primeiro e a resposta fica em cache (60 s) para todos: não pode carregar o que só ele vê
        var home = await Json(await C.Send(HttpMethod.Get, "/api/home", token: o.Access));
        var mine = home.GetProperty("topPlaylists").EnumerateArray().Single(p => p.GetProperty("id").GetGuid() == pl);
        Assert.Equal(1, mine.GetProperty("musicsCount").GetInt32());
        Assert.DoesNotContain(priv.ToString(), mine.GetProperty("musicIds").ToString());
    }

    [Fact]
    public async Task Busca_de_playlists_tambem_nao_revela_musicas_privadas()
    {
        var o = await NewUser();
        var viewer = await NewUser();
        var titulo = "Setlist" + Tag();
        var pl = await NewPlaylist(o, title: titulo);
        var priv = await NewMusic(o, "private");
        (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{priv}", token: o.Access)).EnsureSuccessStatusCode();

        var found = await Json(await C.Send(HttpMethod.Get, $"/api/search?q={titulo}", token: viewer.Access));
        var item = found.GetProperty("playlists").EnumerateArray().Single(p => p.GetProperty("id").GetGuid() == pl);
        Assert.Equal(0, item.GetProperty("musicsCount").GetInt32());
        Assert.DoesNotContain(priv.ToString(), item.GetRawText());
    }

    [Fact]
    public async Task Favoritos_do_perfil_so_mostram_a_cifra_que_ficou_privada_para_quem_pode_abri_la()
    {
        var author = await NewUser();
        var fan = await NewUser();
        var other = await NewUser();
        var admin = await NewAdmin();
        var song = await NewMusic(author);
        (await C.Send(HttpMethod.Post, $"/api/musics/{song}/favorite", token: fan.Access)).EnsureSuccessStatusCode();
        (await C.Send(HttpMethod.Put, $"/api/musics/{song}", Song("private"), author.Access)).EnsureSuccessStatusCode();

        async Task<List<string?>> FavoritesSeenBy(string? token) =>
            (await Json(await C.Send(HttpMethod.Get, $"/api/users/{fan.Id}", token: token))).GetProperty("favorites").EnumerateArray().Select(x => x.GetString()).ToList();

        Assert.Contains(song.ToString(), await FavoritesSeenBy(author.Access)); // é dela
        Assert.Contains(song.ToString(), await FavoritesSeenBy(admin.Access));
        Assert.DoesNotContain(song.ToString(), await FavoritesSeenBy(other.Access));
        Assert.DoesNotContain(song.ToString(), await FavoritesSeenBy(null));
    }

    [Fact]
    public async Task Favoritos_publicos_continuam_aparecendo_no_perfil()
    {
        var fan = await NewUser();
        var song = await NewMusic(await NewUser());
        (await C.Send(HttpMethod.Post, $"/api/musics/{song}/favorite", token: fan.Access)).EnsureSuccessStatusCode();
        var favs = (await Json(await C.Send(HttpMethod.Get, $"/api/users/{fan.Id}"))).GetProperty("favorites").EnumerateArray().Select(x => x.GetString()).ToList();
        Assert.Contains(song.ToString(), favs);
    }

    // ───────── S25: visualizações ─────────

    [Fact]
    public async Task Pessoas_diferentes_continuam_somando_visualizacoes()
    {
        var author = await NewUser();
        var id = await NewMusic(author);

        // três visitantes (IPs diferentes), mesmo navegador
        for (var i = 0; i < 3; i++)
        {
            var req = Api.Req(HttpMethod.Get, $"/api/musics/{id}", ip: Api.NewIp());
            req.Headers.UserAgent.ParseAdd("Mozilla/5.0 Mesmo Navegador");
            (await C.SendAsync(req)).EnsureSuccessStatusCode();
        }
        // duas pessoas com conta, cada uma conta uma vez
        for (var i = 0; i < 2; i++)
        {
            var reader = await NewUser();
            for (var again = 0; again < 3; again++)
            {
                var req = Api.Req(HttpMethod.Get, $"/api/musics/{id}", token: reader.Access, ip: Api.NewIp());
                req.Headers.UserAgent.ParseAdd("Mozilla/5.0 Navegador");
                (await C.SendAsync(req)).EnsureSuccessStatusCode();
            }
        }
        Assert.Equal(5, (await Json(await C.Send(HttpMethod.Get, $"/api/musics/{id}"))).GetProperty("views").GetInt32());
    }
}
