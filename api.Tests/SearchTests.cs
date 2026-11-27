using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ArranjoFacil.API.Models;
using ArranjoFacil.API.Services;
using ArranjoFacil.API.Tests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace ArranjoFacil.API.Tests;

/// <summary>Busca sem acento e pelo trecho da letra.</summary>
[Collection("api")]
public class SearchTests
{
    private readonly ApiFactory _f;
    private readonly HttpClient _c;

    public SearchTests(ApiFactory f)
    {
        _f = f;
        _c = f.Client();
    }

    private static string Unique() => Guid.NewGuid().ToString("N")[..10];

    private async Task<Guid> NewMusic(TestUser u, string title, string artist, string content, string visibility = "public")
    {
        var res = await _c.Send(HttpMethod.Post, "/api/musics",
            new { title, artist, content, originalKey = "G", tuning = "E A D G B E", category = "MPB", visibility }, u.Access);
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private async Task<JsonElement> Search(string q)
    {
        var res = await _c.Send(HttpMethod.Get, "/api/search?q=" + Uri.EscapeDataString(q));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        return await res.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static List<Guid> MusicIds(JsonElement r) => r.GetProperty("musics").EnumerateArray().Select(m => m.GetProperty("id").GetGuid()).ToList();

    // ───────── Sem acento ─────────

    [Fact]
    public async Task Acha_com_ou_sem_acento_e_sem_diferenciar_maiusculas()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var id = await NewMusic(u, $"Ação de Graças {tag}", "Banda Café", "G\nletra qualquer");

        Assert.Contains(id, MusicIds(await Search($"acao de gracas {tag}")));
        Assert.Contains(id, MusicIds(await Search($"AÇÃO DE GRAÇAS {tag}")));
        Assert.Contains(id, MusicIds(await Search($"{tag} BANDA CAFE")));
        Assert.Contains(id, MusicIds(await Search("café")).Concat(MusicIds(await Search("cafe"))));
    }

    [Fact]
    public async Task Lista_de_cifras_tambem_ignora_acento()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var id = await NewMusic(u, $"Coração Valente {tag}", "Artista", "C\nletra");

        var res = await _c.Send(HttpMethod.Get, $"/api/musics?search={Uri.EscapeDataString("coracao valente " + tag)}");
        var ids = (await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().Select(m => m.GetProperty("id").GetGuid()).ToList();
        Assert.Contains(id, ids);
    }

    [Fact]
    public async Task Playlist_tambem_ignora_acento()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var created = await _c.Send(HttpMethod.Post, "/api/playlists", new { title = $"Louvor da Manhã {tag}", description = "Músicas de domingo", visibility = "public" }, u.Access);
        created.EnsureSuccessStatusCode();
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var r = await Search($"louvor da manha {tag}");
        Assert.Contains(id, r.GetProperty("playlists").EnumerateArray().Select(p => p.GetProperty("id").GetGuid()));
        var list = await _c.Send(HttpMethod.Get, $"/api/playlists?search={Uri.EscapeDataString("musicas de domingo " + tag.ToLower())}");
        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
    }

    // ───────── Pelo trecho da letra ─────────

    [Fact]
    public async Task Acha_pelo_verso_e_mostra_o_trecho_com_acento()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var id = await NewMusic(u, $"Título sem relação {tag}", "Fulano",
            $"G        D\nNão adianta nada {tag}\nAm       F\nSó isso importa");

        var r = await Search($"nao adianta nada {tag}");
        var music = r.GetProperty("musics").EnumerateArray().Single(m => m.GetProperty("id").GetGuid() == id);
        Assert.Equal($"Não adianta nada {tag}", music.GetProperty("snippet").GetString());
    }

    [Fact]
    public async Task Acordes_nao_entram_na_busca_pela_letra()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var id = await NewMusic(u, $"Só acordes {tag}", "Fulano", "F#m7        Bbmaj7\nletra simples\nC#m7(b5)  [Dsus4]quase");

        Assert.DoesNotContain(id, MusicIds(await Search("f#m7")));
        Assert.DoesNotContain(id, MusicIds(await Search("bbmaj7")));
        Assert.DoesNotContain(id, MusicIds(await Search("dsus4")));
        Assert.Contains(id, MusicIds(await Search("letra simples")));
        Assert.Contains(id, MusicIds(await Search("quase")));
    }

    [Fact]
    public async Task Cifra_privada_ou_oculta_nao_aparece_pela_letra()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var priv = await NewMusic(u, $"Privada {tag}", "Fulano", $"G\nverso secreto {tag}", "private");
        var hidden = await NewMusic(u, $"Oculta {tag}", "Fulano", $"G\nverso oculto {tag}");
        _f.WithDb(db => { db.Musics.Single(m => m.Id == hidden).IsHidden = true; db.SaveChanges(); return 0; });

        Assert.DoesNotContain(priv, MusicIds(await Search($"verso secreto {tag}")));
        Assert.DoesNotContain(hidden, MusicIds(await Search($"verso oculto {tag}")));
    }

    [Fact]
    public async Task Titulo_ou_artista_vem_antes_de_um_verso()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var pelaLetra = await NewMusic(u, "Outra coisa", "Fulano", $"G\nestrela{tag} no verso");
        var peloTitulo = await NewMusic(u, $"Estrela{tag}", "Fulano", "G\nnada a ver");
        // a música da letra é mais vista, mas o título tem prioridade
        _f.WithDb(db => { db.Musics.Single(m => m.Id == pelaLetra).Views = 500; db.SaveChanges(); return 0; });

        var ids = MusicIds(await Search($"estrela{tag}"));
        Assert.True(ids.IndexOf(peloTitulo) < ids.IndexOf(pelaLetra), "o título deveria vir primeiro");
    }

    [Fact]
    public async Task Editar_a_cifra_atualiza_o_que_a_busca_encontra()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var id = await NewMusic(u, $"Mutável {tag}", "Fulano", $"G\nprimeiro verso {tag}");
        Assert.Contains(id, MusicIds(await Search($"primeiro verso {tag}")));

        var put = await _c.Send(HttpMethod.Put, $"/api/musics/{id}",
            new { title = $"Mutável {tag}", artist = "Fulano", content = $"G\nsegundo verso {tag}", originalKey = "G", tuning = "E A D G B E", category = "MPB", visibility = "public" }, u.Access);
        Assert.True(put.IsSuccessStatusCode, await put.Content.ReadAsStringAsync());

        Assert.Contains(id, MusicIds(await Search($"segundo verso {tag}")));
        Assert.DoesNotContain(id, MusicIds(await Search($"primeiro verso {tag}")));
    }

    [Fact]
    public async Task Curtidas_e_visualizacoes_nao_quebram_o_indice()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var id = await NewMusic(u, $"Estável {tag}", "Fulano", $"G\nverso estável {tag}");
        (await _c.Send(HttpMethod.Get, $"/api/musics/{id}")).EnsureSuccessStatusCode();
        (await _c.Send(HttpMethod.Post, $"/api/musics/{id}/favorite", token: u.Access)).EnsureSuccessStatusCode();

        Assert.Contains(id, MusicIds(await Search($"verso estavel {tag}")));
    }

    [Fact]
    public async Task Caracteres_especiais_na_busca_nao_viram_curinga()
    {
        var u = await Api.NewUser(_f, _c);
        var id = await NewMusic(u, "Cem por cento", "Fulano", "G\n100% verdade");

        // "%" e "_" são curingas do LIKE: aqui precisam valer só como texto
        Assert.Contains(id, MusicIds(await Search("100% verdade")));
        Assert.DoesNotContain(id, MusicIds(await Search("1%0 verdade")));
        Assert.DoesNotContain(id, MusicIds(await Search("cem_por")));
    }

    // ───────── Preenchimento das cifras antigas ─────────

    [Fact]
    public async Task Cifras_antigas_sem_texto_de_busca_sao_preenchidas()
    {
        var u = await Api.NewUser(_f, _c);
        var tag = Unique();
        var id = Guid.NewGuid();
        _f.WithDb(db =>
        {
            var antiga = new Music { Id = id, Title = $"Antiga {tag}", Artist = "Fulano", Content = $"G\nverso antigo {tag}", AuthorId = u.Id };
            db.Musics.Add(antiga);
            db.SaveChanges();
            // simula uma linha anterior à migração (a coluna ainda vazia)
            antiga.SearchText = "";
            db.SaveChanges();
            return 0;
        });

        await _f.WithScope(async sp => await SearchBackfill.RunAsync(sp.GetRequiredService<ArranjoFacil.API.Data.ApplicationDbContext>()));

        Assert.Contains(id, MusicIds(await Search($"verso antigo {tag}")));
    }
}

public class SearchIndexTests
{
    [Theory]
    [InlineData("Ação de GRAÇAS", "acao de gracas")]
    [InlineData("  Não   adianta\tnada  ", "nao adianta nada")]
    [InlineData("Pão de Açúcar", "pao de acucar")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void Fold_tira_acento_caixa_e_espacos_extras(string? entrada, string esperado) =>
        Assert.Equal(esperado, SearchIndex.Fold(entrada));

    [Fact]
    public void LyricLines_descarta_linhas_de_acordes_e_acordes_entre_colchetes()
    {
        var linhas = SearchIndex.LyricLines("[Intro]\nG   D   Em   C\nNoite [G]feliz, noite [D]feliz\n\n| Am | F |\nSó isso").ToList();
        Assert.Equal(new[] { "Noite feliz, noite feliz", "Só isso" }, linhas);
    }

    [Fact]
    public void Snippet_devolve_a_linha_original_ou_nada()
    {
        const string c = "G   D\nNão adianta nada\nC   G\nSó isso";
        Assert.Equal("Não adianta nada", SearchIndex.Snippet(c, "nao adianta"));
        Assert.Null(SearchIndex.Snippet(c, "inexistente"));
        Assert.Null(SearchIndex.Snippet(c, ""));
    }

    [Fact]
    public void Texto_guardado_tem_limite()
    {
        var letra = string.Join('\n', Enumerable.Repeat("uma linha longa de letra para encher o limite", 2000));
        var m = new Music { Title = "T", Artist = "A", Content = letra };
        Assert.True(SearchIndex.ForMusic(m).Length <= SearchIndex.MaxLength);
    }
}
