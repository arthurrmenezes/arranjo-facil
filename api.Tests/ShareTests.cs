using System.Net.Http.Json;
using System.Text.Json;
using ArranjoFacil.API.Tests.Infrastructure;

namespace ArranjoFacil.API.Tests;

/// <summary>Prévia do WhatsApp/Telegram: só conteúdo público aparece, e nada vira HTML solto.</summary>
[Collection("api")]
public class ShareTests
{
    private readonly ApiFactory _f;
    private readonly HttpClient _c;

    public ShareTests(ApiFactory f)
    {
        _f = f;
        _c = f.Client();
    }

    private async Task<Guid> NewPlaylist(TestUser u, string title, string visibility, string? description = null)
    {
        var res = await _c.Send(HttpMethod.Post, "/api/playlists", new { title, description, visibility }, u.Access);
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private async Task<string> Html(string path)
    {
        var res = await _c.Send(HttpMethod.Get, path);
        Assert.Equal(System.Net.HttpStatusCode.OK, res.StatusCode);
        Assert.StartsWith("text/html", res.Content.Headers.ContentType!.MediaType);
        return await res.Content.ReadAsStringAsync();
    }

    [Fact]
    public async Task Playlist_publica_tem_titulo_descricao_e_link_do_site()
    {
        var u = await Api.NewUser(_f, _c);
        var id = await NewPlaylist(u, "Culto de domingo", "public", "Louvores da manhã");

        var html = await Html($"/api/share/playlists/{id}");

        Assert.Contains("<meta property=\"og:title\" content=\"Culto de domingo\">", html);
        Assert.Contains("Louvores da manhã", html);
        Assert.Contains($"https://site.test/playlists/{id}", html);
    }

    [Fact]
    public async Task Playlist_privada_recebe_previa_generica_sem_vazar_o_titulo()
    {
        var u = await Api.NewUser(_f, _c);
        var id = await NewPlaylist(u, "Segredo-da-banda", "private");

        var html = await Html($"/api/share/playlists/{id}");

        Assert.DoesNotContain("Segredo-da-banda", html);
        Assert.Contains("og:title", html);
    }

    [Fact]
    public async Task Playlist_oculta_pela_moderacao_nao_aparece()
    {
        var u = await Api.NewUser(_f, _c);
        var id = await NewPlaylist(u, "Titulo-ocultado", "public");
        _f.WithDb(db => { db.Playlists.Single(p => p.Id == id).IsHidden = true; db.SaveChanges(); return 0; });

        Assert.DoesNotContain("Titulo-ocultado", await Html($"/api/share/playlists/{id}"));
    }

    [Fact]
    public async Task Titulo_com_html_e_escapado()
    {
        var u = await Api.NewUser(_f, _c);
        var id = await NewPlaylist(u, "<script>alert(1)</script>", "public", "\"><img src=x onerror=alert(2)>");

        var html = await Html($"/api/share/playlists/{id}");

        Assert.DoesNotContain("<script>alert(1)", html);
        Assert.DoesNotContain("<img src=x", html);
        Assert.Contains("&lt;script&gt;", html);
    }

    [Fact]
    public async Task Id_inexistente_devolve_previa_generica()
    {
        var html = await Html($"/api/share/playlists/{Guid.NewGuid()}");
        Assert.Contains("Arranjo Fácil", html);
    }

    [Fact]
    public async Task Cifra_publica_mostra_titulo_e_tom_mas_privada_nao()
    {
        var u = await Api.NewUser(_f, _c);
        Guid Create(string visibility, string title)
        {
            var res = _c.Send(HttpMethod.Post, "/api/musics",
                new { title, artist = "Artista", content = "C\nletra", originalKey = "G", tuning = "E A D G B E", category = "MPB", visibility }, u.Access).Result;
            res.EnsureSuccessStatusCode();
            return res.Content.ReadFromJsonAsync<JsonElement>().Result.GetProperty("id").GetGuid();
        }
        var pub = Create("public", "Cifra-publica");
        var priv = Create("private", "Cifra-privada");

        var ok = await Html($"/api/share/musics/{pub}");
        Assert.Contains("Cifra-publica", ok);
        Assert.Contains("Tom original: G", ok);
        Assert.DoesNotContain("Cifra-privada", await Html($"/api/share/musics/{priv}"));
    }

    [Fact]
    public async Task Sem_capa_a_previa_usa_a_imagem_padrao_do_site()
    {
        var u = await Api.NewUser(_f, _c);
        var id = await NewPlaylist(u, "Sem capa", "public");

        var html = await Html($"/api/share/playlists/{id}");

        Assert.Contains("<meta property=\"og:image\" content=\"https://site.test/og-default.png\">", html);
        Assert.Contains("og-default.png", await Html($"/api/share/playlists/{Guid.NewGuid()}"));
    }
}
