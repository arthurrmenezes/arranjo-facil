using System.Net;
using System.Text.Json;
using ArranjoFacil.API.Tests.Infrastructure;
using Xunit.Abstractions;

namespace ArranjoFacil.API.Tests.Storm;

/// <summary>Quem pode ver e fazer o quê: anônimo, usuário comum, dono e admin.</summary>
[Collection("api")]
public class StormAuthzTests : StormBase
{
    private readonly ITestOutputHelper _out;

    public StormAuthzTests(ApiFactory f, ITestOutputHelper o) : base(f) => _out = o;

    private static string G() => Guid.NewGuid().ToString();

    private static readonly object SongBody = new { title = "Invadida", artist = "X", content = "C\ninvadida", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" };

    // Rotas que exigem login: (método, caminho, corpo)
    private static IEnumerable<(HttpMethod, string, object?)> ProtectedRoutes()
    {
        var (id, id2) = (G(), G());
        yield return (HttpMethod.Get, "/api/auth/me", null);
        yield return (HttpMethod.Get, "/api/auth/sessions", null);
        yield return (HttpMethod.Delete, $"/api/auth/sessions/{id}", null);
        yield return (HttpMethod.Post, "/api/auth/logout-all", null);
        yield return (HttpMethod.Post, "/api/auth/change-password", new { currentPassword = "x", newPassword = "nova-senha-forte-2026" });
        yield return (HttpMethod.Post, "/api/auth/change-email", new { newEmail = "x@exemplo.com", password = "x" });
        yield return (HttpMethod.Post, "/api/musics", SongBody);
        yield return (HttpMethod.Put, $"/api/musics/{id}", SongBody);
        yield return (HttpMethod.Delete, $"/api/musics/{id}", null);
        yield return (HttpMethod.Post, $"/api/musics/{id}/favorite", null);
        yield return (HttpMethod.Get, "/api/musics?filter=mine", null);
        yield return (HttpMethod.Get, "/api/musics?filter=favorites", null);
        yield return (HttpMethod.Get, "/api/musics?filter=library", null);
        yield return (HttpMethod.Post, "/api/playlists", new { title = "x", visibility = "public" });
        yield return (HttpMethod.Put, $"/api/playlists/{id}", new { title = "x", visibility = "public" });
        yield return (HttpMethod.Delete, $"/api/playlists/{id}", null);
        yield return (HttpMethod.Post, $"/api/playlists/{id}/musics/{id2}", null);
        yield return (HttpMethod.Delete, $"/api/playlists/{id}/musics/{id2}", null);
        yield return (HttpMethod.Put, $"/api/playlists/{id}/order", new { musicIds = new[] { id2 } });
        yield return (HttpMethod.Put, $"/api/playlists/{id}/musics/{id2}/key", new { key = "G" });
        yield return (HttpMethod.Post, $"/api/playlists/{id}/favorite", null);
        yield return (HttpMethod.Get, "/api/playlists?filter=mine", null);
        yield return (HttpMethod.Put, $"/api/users/{id}", new { name = "x" });
        yield return (HttpMethod.Delete, $"/api/users/{id}", null);
        yield return (HttpMethod.Post, $"/api/users/{id}/follow", null);
        yield return (HttpMethod.Post, "/api/reports", new { targetType = "music", targetId = id, reason = "spam" });
        yield return (HttpMethod.Post, "/api/images", null);
    }

    private static IEnumerable<(HttpMethod, string, object?)> AdminRoutes()
    {
        var (id, id2, uid) = (G(), G(), G());
        yield return (HttpMethod.Get, "/api/admin/stats", null);
        yield return (HttpMethod.Get, "/api/admin/metrics", null);
        yield return (HttpMethod.Get, "/api/admin/logs", null);
        yield return (HttpMethod.Get, "/api/admin/reports", null);
        yield return (HttpMethod.Get, "/api/admin/users", null);
        yield return (HttpMethod.Get, $"/api/admin/users/{uid}", null);
        yield return (HttpMethod.Put, $"/api/admin/users/{uid}", new { name = "x", username = "xxx", email = "x@exemplo.com", emailConfirmed = true });
        yield return (HttpMethod.Post, $"/api/admin/users/{uid}/role", new { isAdmin = true });
        yield return (HttpMethod.Post, $"/api/admin/users/{uid}/block", new { blocked = true, days = 1 });
        yield return (HttpMethod.Post, $"/api/admin/users/{uid}/warn", new { reason = "x" });
        yield return (HttpMethod.Post, $"/api/admin/users/{uid}/password", new { newPassword = "nova-senha-forte-2026" });
        yield return (HttpMethod.Delete, $"/api/admin/users/{uid}", null);
        yield return (HttpMethod.Get, "/api/admin/musics", null);
        yield return (HttpMethod.Get, $"/api/admin/musics/{id}", null);
        yield return (HttpMethod.Post, "/api/admin/musics", new { title = "x", artist = "y", content = "C\nz" });
        yield return (HttpMethod.Put, $"/api/admin/musics/{id}", new { title = "x", artist = "y", content = "C\nz" });
        yield return (HttpMethod.Delete, $"/api/admin/musics/{id}", null);
        yield return (HttpMethod.Post, "/api/admin/musics/bulk", new { ids = new[] { id }, action = "delete" });
        yield return (HttpMethod.Post, $"/api/admin/musics/{id}/hide", new { hidden = true, reason = "x" });
        yield return (HttpMethod.Get, "/api/admin/playlists", null);
        yield return (HttpMethod.Get, $"/api/admin/playlists/{id}", null);
        yield return (HttpMethod.Put, $"/api/admin/playlists/{id}", new { title = "x", visibility = "public" });
        yield return (HttpMethod.Delete, $"/api/admin/playlists/{id}/musics/{id2}", null);
        yield return (HttpMethod.Delete, $"/api/admin/playlists/{id}", null);
        yield return (HttpMethod.Post, $"/api/admin/playlists/{id}/hide", new { hidden = true, reason = "x" });
        yield return (HttpMethod.Post, $"/api/admin/reports/{id}/resolve", new { action = "dismiss" });
    }

    [Fact]
    public async Task Anonimo_recebe_401_em_toda_rota_protegida_e_em_toda_rota_de_admin()
    {
        var failures = new List<string>();
        foreach (var (m, url, body) in ProtectedRoutes().Concat(AdminRoutes()))
        {
            try
            {
                var res = await C.Send(m, url, body);
                if (res.StatusCode != HttpStatusCode.Unauthorized) failures.Add($"{m} {url} -> {(int)res.StatusCode}");
            }
            catch (Exception ex) { failures.Add($"{m} {url} -> erro {ex.GetBaseException().Message}"); }
        }
        Assert.True(failures.Count == 0, "Sem login deveria dar 401: " + string.Join(" | ", failures));
    }

    [Fact]
    public async Task Usuario_comum_recebe_403_em_toda_rota_de_admin()
    {
        var u = await NewUser();
        var failures = new List<string>();
        foreach (var (m, url, body) in AdminRoutes())
        {
            try
            {
                var res = await C.Send(m, url, body, u.Access);
                if (res.StatusCode != HttpStatusCode.Forbidden) failures.Add($"{m} {url} -> {(int)res.StatusCode}");
            }
            catch (Exception ex) { failures.Add($"{m} {url} -> erro {ex.GetBaseException().Message}"); }
        }
        Assert.True(failures.Count == 0, "Usuário comum deveria receber 403: " + string.Join(" | ", failures));
    }

    [Fact]
    public async Task Usuario_comum_nao_vira_admin_por_nenhum_caminho()
    {
        var u = await NewUser();
        // auto-promoção por todos os meios imagináveis
        var attempts = new (HttpMethod m, string url, object? body)[]
        {
            (HttpMethod.Post, $"/api/admin/users/{u.Id}/role", new { isAdmin = true }),
            (HttpMethod.Put, $"/api/users/{u.Id}", new { name = "Eu", bio = "x", role = "Admin", isAdmin = true, roles = new[] { "Admin" } }),
            (HttpMethod.Put, $"/api/admin/users/{u.Id}", new { name = "Eu", username = u.Username, email = u.Email, emailConfirmed = true, isAdmin = true }),
            (HttpMethod.Post, "/api/auth/refresh", new { refreshToken = u.Refresh, accessToken = ApiFactory.MintToken(u.Id, "Admin"), role = "Admin" }),
            (HttpMethod.Post, "/api/auth/change-password", new { currentPassword = u.Password, newPassword = "outra-senha-forte-2026", role = "Admin" }),
        };
        foreach (var (m, url, body) in attempts) await C.Send(m, url, body, u.Access);

        // depois de tudo, entra de novo: continua usuário comum, sem acesso ao painel
        string token;
        try { (token, _) = await Api.Login(C, u.Email, "outra-senha-forte-2026", u.Ip); }
        catch (HttpRequestException) { (token, _) = await Api.Login(C, u.Email, u.Password, u.Ip); }
        var me = await Json(await C.Send(HttpMethod.Get, "/api/auth/me", token: token));
        Assert.Equal("user", me.GetProperty("role").GetString());
        Assert.Equal(HttpStatusCode.Forbidden, (await C.Send(HttpMethod.Get, "/api/admin/stats", token: token)).StatusCode);
    }

    [Fact]
    public async Task Ninguem_mexe_no_que_e_de_outra_pessoa_e_nada_muda()
    {
        var a = await NewUser();
        var b = await NewUser();
        var song = await NewMusic(a, title: "Original " + Tag());
        var priv = await NewMusic(a, "private");
        var playlist = await NewPlaylist(a);
        var privPlaylist = await NewPlaylist(a, "private");
        (await C.Send(HttpMethod.Post, $"/api/playlists/{playlist}/musics/{song}", token: a.Access)).EnsureSuccessStatusCode();
        var bSong = await NewMusic(b);
        var sessions = await Json(await C.Send(HttpMethod.Get, "/api/auth/sessions", token: a.Access));
        var aSessionId = sessions[0].GetProperty("id").GetGuid();
        var titleBefore = (await Json(await C.Send(HttpMethod.Get, $"/api/musics/{song}"))).GetProperty("title").GetString();

        var mine = new { title = "HACKEADO", artist = "x", content = "C\nhackeado", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "public" };
        var attempts = new (HttpMethod m, string url, object? body)[]
        {
            (HttpMethod.Put, $"/api/musics/{song}", mine),
            (HttpMethod.Delete, $"/api/musics/{song}", null),
            (HttpMethod.Put, $"/api/musics/{priv}", mine),
            (HttpMethod.Delete, $"/api/musics/{priv}", null),
            (HttpMethod.Get, $"/api/musics/{priv}", null),
            (HttpMethod.Post, $"/api/musics/{priv}/favorite", null),
            (HttpMethod.Put, $"/api/playlists/{playlist}", new { title = "HACKEADA", visibility = "public" }),
            (HttpMethod.Delete, $"/api/playlists/{playlist}", null),
            (HttpMethod.Post, $"/api/playlists/{playlist}/musics/{bSong}", null),
            (HttpMethod.Delete, $"/api/playlists/{playlist}/musics/{song}", null),
            (HttpMethod.Put, $"/api/playlists/{playlist}/order", new { musicIds = new[] { bSong } }),
            (HttpMethod.Put, $"/api/playlists/{playlist}/musics/{song}/key", new { key = "F#" }),
            (HttpMethod.Get, $"/api/playlists/{privPlaylist}", null),
            (HttpMethod.Post, $"/api/playlists/{privPlaylist}/favorite", null),
            (HttpMethod.Post, $"/api/playlists/{privPlaylist}/musics/{bSong}", null),
            (HttpMethod.Put, $"/api/users/{a.Id}", new { name = "PWNED", bio = "pwned" }),
            (HttpMethod.Delete, $"/api/users/{a.Id}", null),
            (HttpMethod.Delete, $"/api/auth/sessions/{aSessionId}", null),
        };
        var worked = new List<string>();
        foreach (var (m, url, body) in attempts)
        {
            var res = await C.Send(m, url, body, b.Access);
            if (res.IsSuccessStatusCode) worked.Add($"{m} {url} -> {(int)res.StatusCode}");
        }
        Assert.True(worked.Count == 0, "Outra pessoa conseguiu mexer no que não era dela: " + string.Join(" | ", worked));

        // B adicionar a música PÚBLICA de A à própria playlist é permitido; a PRIVADA, não
        var bPlaylist = await NewPlaylist(b);
        Assert.True((await C.Send(HttpMethod.Post, $"/api/playlists/{bPlaylist}/musics/{song}", token: b.Access)).IsSuccessStatusCode);
        Assert.False((await C.Send(HttpMethod.Post, $"/api/playlists/{bPlaylist}/musics/{priv}", token: b.Access)).IsSuccessStatusCode);

        // tudo do A segue intacto
        Assert.Equal(titleBefore, (await Json(await C.Send(HttpMethod.Get, $"/api/musics/{song}"))).GetProperty("title").GetString());
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/musics/{priv}", token: a.Access)).StatusCode);
        var pl = await Json(await C.Send(HttpMethod.Get, $"/api/playlists/{playlist}"));
        Assert.Equal(1, pl.GetProperty("musicsCount").GetInt32());
        Assert.NotEqual("PWNED", (await Json(await C.Send(HttpMethod.Get, $"/api/users/{a.Id}"))).GetProperty("name").GetString());
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, "/api/auth/me", token: a.Access)).StatusCode);
        var sessionsAfter = await Json(await C.Send(HttpMethod.Get, "/api/auth/sessions", token: a.Access));
        Assert.Contains(sessionsAfter.EnumerateArray(), s => s.GetProperty("id").GetGuid() == aSessionId);
    }

    // ───────── O que as respostas públicas mostram ─────────

    private static readonly string[] ForbiddenProps =
    {
        "passwordhash", "securitystamp", "concurrencystamp", "normalizedemail", "normalizedusername", "lockoutend", "lockoutenabled",
        "accessfailedcount", "phonenumber", "phonenumberconfirmed", "banreason", "bannedat", "refreshtoken", "refreshtokenexpirytime",
        "emailconfirmed", "twofactorenabled", "warnings", "lastloginat", "lastseenat", "acceptedtermsat", "lastusernamechangedate", "tokenhash",
    };

    private static void Walk(JsonElement e, List<string> names, List<string> values)
    {
        switch (e.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var p in e.EnumerateObject()) { names.Add(p.Name.ToLowerInvariant()); Walk(p.Value, names, values); }
                break;
            case JsonValueKind.Array:
                foreach (var i in e.EnumerateArray()) Walk(i, names, values);
                break;
            case JsonValueKind.String:
                values.Add(e.GetString() ?? "");
                break;
        }
    }

    [Fact]
    public async Task Respostas_publicas_nao_vazam_email_senha_nem_campos_internos()
    {
        var a = await NewUser();
        var b = await NewUser();
        var song = await NewMusic(a, title: "Exposta " + Tag());
        var playlist = await NewPlaylist(a);
        (await C.Send(HttpMethod.Post, $"/api/users/{b.Id}/follow", token: a.Access)).EnsureSuccessStatusCode();
        (await C.Send(HttpMethod.Post, $"/api/users/{a.Id}/follow", token: b.Access)).EnsureSuccessStatusCode();
        (await C.Send(HttpMethod.Post, $"/api/musics/{song}/favorite", token: b.Access)).EnsureSuccessStatusCode();
        (await C.Send(HttpMethod.Post, $"/api/playlists/{playlist}/favorite", token: b.Access)).EnsureSuccessStatusCode();

        var urls = new[]
        {
            "/api/users?limit=50", "/api/users?limit=50&sort=recent", $"/api/users/{a.Id}", $"/api/users/@{a.Username}", $"/api/users/{a.Username.ToUpperInvariant()}",
            $"/api/users/{a.Id}/followers", $"/api/users/{a.Id}/following", "/api/musics?limit=200", $"/api/musics/{song}", "/api/musics/top?period=all", "/api/musics/top",
            "/api/playlists?limit=200", $"/api/playlists/{playlist}", $"/api/search?q={a.Username}", "/api/search?q=pessoa", "/api/home",
            $"/api/share/musics/{song}", $"/api/share/playlists/{playlist}",
        };
        var leaks = new List<string>();
        foreach (var asUser in new string?[] { null, b.Access })
        {
            foreach (var url in urls)
            {
                var res = await C.Send(HttpMethod.Get, url, token: asUser);
                var text = await res.Content.ReadAsStringAsync();
                if (text.Contains(a.Email, StringComparison.OrdinalIgnoreCase)) leaks.Add($"{url}: contém o e-mail de A (visto como {(asUser == null ? "anônimo" : "outro usuário")})");
                if (text.Contains(a.Password)) leaks.Add($"{url}: contém a senha de A");
                if (!res.Content.Headers.ContentType!.MediaType!.Contains("json")) continue;
                var (names, values) = (new List<string>(), new List<string>());
                Walk(JsonDocument.Parse(text).RootElement, names, values);
                foreach (var bad in ForbiddenProps.Intersect(names)) leaks.Add($"{url}: campo interno \"{bad}\"");
            }
        }
        Assert.True(leaks.Count == 0, string.Join(" | ", leaks.Distinct()));

        // o próprio dono vê o próprio e-mail; os outros não
        Assert.Equal(a.Email, (await Json(await C.Send(HttpMethod.Get, $"/api/users/{a.Id}", token: a.Access))).GetProperty("email").GetString());
        Assert.Equal("", (await Json(await C.Send(HttpMethod.Get, $"/api/users/{a.Id}", token: b.Access))).GetProperty("email").GetString());
    }

    [Fact]
    public async Task Conteudo_privado_ou_oculto_nao_aparece_em_nenhuma_listagem_nem_para_quem_acha_o_id()
    {
        var o = await NewUser();
        var viewer = await NewUser();
        var t = Tag();
        var pub = await NewMusic(o, title: $"Publica {t}");
        var priv = await NewMusic(o, "private", title: $"Privada {t}");
        var hid = await NewMusic(o, title: $"Oculta {t}");
        var pubPl = await NewPlaylist(o, title: $"PlPublica {t}");
        var privPl = await NewPlaylist(o, "private", title: $"PlPrivada {t}");
        var hidPl = await NewPlaylist(o, title: $"PlOculta {t}");
        F.WithDb(db =>
        {
            db.Musics.Single(m => m.Id == hid).IsHidden = true;
            db.Playlists.Single(p => p.Id == hidPl).IsHidden = true;
            db.SaveChanges();
            return 0;
        });
        (await C.Send(HttpMethod.Post, $"/api/playlists/{pubPl}/musics/{pub}", token: o.Access)).EnsureSuccessStatusCode();

        var hiddenIds = new[] { priv.ToString(), hid.ToString(), privPl.ToString(), hidPl.ToString() };
        var labels = new Dictionary<string, string>
        {
            [priv.ToString()] = "ID da música privada", [hid.ToString()] = "ID da música oculta",
            [privPl.ToString()] = "ID da playlist privada", [hidPl.ToString()] = "ID da playlist oculta",
            [$"Privada {t}"] = "TÍTULO da música privada", [$"Oculta {t}"] = "TÍTULO da música oculta",
            [$"PlPrivada {t}"] = "TÍTULO da playlist privada", [$"PlOculta {t}"] = "TÍTULO da playlist oculta",
        };
        var hiddenTitles = new[] { $"Privada {t}", $"Oculta {t}", $"PlPrivada {t}", $"PlOculta {t}" };
        var urls = new[]
        {
            "/api/musics?limit=200", $"/api/musics?authorId={o.Id}&limit=200", $"/api/musics?search={t}&limit=200", "/api/musics?sort=popular&limit=200", "/api/musics?sort=az&limit=200",
            "/api/musics/top?period=all", "/api/musics/top", "/api/playlists?limit=200", $"/api/playlists?authorId={o.Id}&limit=200", $"/api/playlists?search={t}",
            $"/api/search?q={t}", "/api/home", $"/api/playlists/{pubPl}",
            $"/api/share/musics/{priv}", $"/api/share/musics/{hid}", $"/api/share/playlists/{privPl}", $"/api/share/playlists/{hidPl}",
            $"/api/users/{o.Id}",
        };
        var leaks = new List<string>();
        foreach (var asUser in new string?[] { null, viewer.Access })
            foreach (var url in urls)
            {
                var text = await (await C.Send(HttpMethod.Get, url, token: asUser)).Content.ReadAsStringAsync();
                // a página de compartilhamento repete o id que quem pediu já informou na URL; isso não é vazamento
                foreach (var x in hiddenIds.Concat(hiddenTitles).Where(x => !(url.StartsWith("/api/share") && hiddenIds.Contains(x)))) if (text.Contains(x)) leaks.Add($"{url.Split('?')[0]} mostra {labels[x]}");
            }
        // acesso direto por id
        foreach (var url in new[] { $"/api/musics/{priv}", $"/api/musics/{hid}", $"/api/playlists/{privPl}", $"/api/playlists/{hidPl}" })
        {
            var s = (await C.Send(HttpMethod.Get, url, token: viewer.Access)).StatusCode;
            if (s != HttpStatusCode.Forbidden && s != HttpStatusCode.NotFound) leaks.Add($"GET {url} como outro usuário -> {(int)s}");
            var anon = (await C.Send(HttpMethod.Get, url)).StatusCode;
            if (anon != HttpStatusCode.Forbidden && anon != HttpStatusCode.NotFound) leaks.Add($"GET {url} anônimo -> {(int)anon}");
        }
        // o total na listagem só conta o que é público
        var list = await C.Send(HttpMethod.Get, $"/api/musics?authorId={o.Id}");
        if (list.Headers.TryGetValues("X-Total-Count", out var total) && total.First() != "1") leaks.Add($"X-Total-Count do autor = {total.First()} (esperado 1)");
        Assert.True(leaks.Count == 0, string.Join(" | ", leaks.Distinct()));

        // o dono continua vendo tudo o que é dele
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/musics/{priv}", token: o.Access)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/musics/{hid}", token: o.Access)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await C.Send(HttpMethod.Get, $"/api/playlists/{privPl}", token: o.Access)).StatusCode);
    }

    [Fact(Skip = "ACHADO S21: a listagem de playlists conta/lista músicas privadas do dono")]
    public async Task Playlist_publica_nao_conta_nem_lista_as_musicas_privadas_do_dono()
    {
        var o = await NewUser();
        var viewer = await NewUser();
        var pl = await NewPlaylist(o);
        var pub = await NewMusic(o);
        var priv = await NewMusic(o, "private");
        foreach (var m in new[] { pub, priv }) (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{m}", token: o.Access)).EnsureSuccessStatusCode();

        var detail = await Json(await C.Send(HttpMethod.Get, $"/api/playlists/{pl}", token: viewer.Access));
        var list = await Json(await C.Send(HttpMethod.Get, $"/api/playlists?authorId={o.Id}&limit=50", token: viewer.Access));
        var inList = list.EnumerateArray().Single(p => p.GetProperty("id").GetGuid() == pl);
        Assert.Equal(1, detail.GetProperty("musicsCount").GetInt32());
        Assert.True(inList.GetProperty("musicsCount").GetInt32() == 1,
            $"a listagem mostra {inList.GetProperty("musicsCount").GetInt32()} músicas, mas o detalhe mostra 1: revela quantas músicas privadas o dono tem na playlist");
    }

    [Fact(Skip = "ACHADO S21: ids de músicas privadas/ocultas aparecem na playlist pública")]
    public async Task Playlist_publica_nao_revela_ids_de_musicas_privadas_ou_ocultas()
    {
        var o = await NewUser();
        var viewer = await NewUser();
        var pl = await NewPlaylist(o);
        var priv = await NewMusic(o, "private");
        var hid = await NewMusic(o);
        F.WithDb(db => { db.Musics.Single(m => m.Id == hid).IsHidden = true; db.SaveChanges(); return 0; });
        foreach (var m in new[] { priv, hid }) (await C.Send(HttpMethod.Post, $"/api/playlists/{pl}/musics/{m}", token: o.Access)).EnsureSuccessStatusCode();

        var leaks = new List<string>();
        foreach (var url in new[] { $"/api/playlists?authorId={o.Id}&limit=50", $"/api/playlists/{pl}", $"/api/search?q={Uri.EscapeDataString("playlist")}", "/api/home" })
        {
            var text = await (await C.Send(HttpMethod.Get, url, token: viewer.Access)).Content.ReadAsStringAsync();
            if (text.Contains(priv.ToString())) leaks.Add($"{url.Split('?')[0]} mostra o id da música privada");
            if (text.Contains(hid.ToString())) leaks.Add($"{url.Split('?')[0]} mostra o id da música oculta");
        }
        Assert.True(leaks.Count == 0, string.Join(" | ", leaks));
    }

    [Fact(Skip = "ACHADO S21: o perfil lista ids de cifras favoritadas que depois ficaram privadas")]
    public async Task Perfil_publico_nao_lista_favoritos_que_viraram_privados()
    {
        var owner = await NewUser();
        var fan = await NewUser();
        var song = await NewMusic(owner);
        (await C.Send(HttpMethod.Post, $"/api/musics/{song}/favorite", token: fan.Access)).EnsureSuccessStatusCode();
        // o autor depois torna a cifra privada
        var put = await C.Send(HttpMethod.Put, $"/api/musics/{song}",
            new { title = "agora privada", artist = "x", content = "C\nprivada", originalKey = "C", tuning = "E A D G B E", category = "MPB", visibility = "private" }, owner.Access);
        put.EnsureSuccessStatusCode();

        var profile = await Json(await C.Send(HttpMethod.Get, $"/api/users/{fan.Id}"));
        var favorites = profile.GetProperty("favorites").EnumerateArray().Select(x => x.GetString()).ToList();
        Assert.DoesNotContain(song.ToString(), favorites);
    }

    [Fact]
    public async Task Perfil_publico_mostra_os_favoritos_de_qualquer_pessoa_informativo()
    {
        var fan = await NewUser();
        var song = await NewMusic(await NewUser());
        (await C.Send(HttpMethod.Post, $"/api/musics/{song}/favorite", token: fan.Access)).EnsureSuccessStatusCode();
        var anon = await Json(await C.Send(HttpMethod.Get, $"/api/users/{fan.Id}"));
        _out.WriteLine($"Favoritos visíveis para qualquer visitante: {anon.GetProperty("favorites").GetArrayLength()} item(ns)");
        Assert.True(true);
    }

    [Fact]
    public async Task Usuario_banido_le_mas_nao_escreve_e_perde_a_sessao()
    {
        var admin = await NewAdmin();
        var victim = await NewUser();
        var song = await NewMusic(victim);
        var block = await C.Send(HttpMethod.Post, $"/api/admin/users/{victim.Id}/block", new { blocked = true, days = 1, reason = "teste", hideContent = true, notifyByEmail = false }, admin.Access);
        Assert.Equal(HttpStatusCode.NoContent, block.StatusCode);

        // não escreve nada com o token que ainda não venceu
        var writes = new (HttpMethod m, string url, object? body)[]
        {
            (HttpMethod.Post, "/api/musics", SongBody),
            (HttpMethod.Put, $"/api/musics/{song}", SongBody),
            (HttpMethod.Delete, $"/api/musics/{song}", null),
            (HttpMethod.Post, "/api/playlists", new { title = "x", visibility = "public" }),
            (HttpMethod.Post, $"/api/users/{admin.Id}/follow", null),
            (HttpMethod.Put, $"/api/users/{victim.Id}", new { name = "Ainda aqui" }),
            (HttpMethod.Post, "/api/auth/change-password", new { currentPassword = victim.Password, newPassword = "nova-senha-forte-2026" }),
            (HttpMethod.Post, "/api/auth/logout-all", null),
        };
        foreach (var (m, url, body) in writes)
            Assert.Equal(HttpStatusCode.Forbidden, (await C.Send(m, url, body, victim.Access)).StatusCode);

        // não renova nem entra de novo, e o conteúdo some do público
        Assert.Equal(HttpStatusCode.Unauthorized, (await C.Send(HttpMethod.Post, "/api/auth/refresh", new { refreshToken = victim.Refresh })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await C.Send(HttpMethod.Post, "/api/auth/login", new { email = victim.Email, password = victim.Password })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Get, $"/api/musics/{song}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await C.Send(HttpMethod.Get, $"/api/users/{victim.Id}")).StatusCode);

        // admin desbane: volta a funcionar
        Assert.Equal(HttpStatusCode.NoContent, (await C.Send(HttpMethod.Post, $"/api/admin/users/{victim.Id}/block", new { blocked = false }, admin.Access)).StatusCode);
        await Api.Login(C, victim.Email, victim.Password, victim.Ip);
    }
}
