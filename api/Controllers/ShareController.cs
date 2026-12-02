using ArranjoFacil.API.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

/// <summary>
/// Páginas mínimas com as tags Open Graph, para o WhatsApp, Telegram, Facebook etc. mostrarem
/// uma prévia (título, descrição e capa) quando alguém cola o link de uma playlist ou cifra.
/// O site é um app de uma página só, então não tem essas tags; o Vercel manda os robôs destes
/// serviços para cá (veja vercel.json). Só conteúdo público e não ocultado aparece; o resto
/// recebe uma prévia genérica, sem revelar que existe.
/// </summary>
[ApiController]
[Route("api/share")]
public class ShareController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly IConfiguration _config;

    public ShareController(ApplicationDbContext context, IConfiguration config)
    {
        _context = context;
        _config = config;
    }

    private string FrontendUrl => (_config["App:FrontendUrl"] ?? "http://localhost:5173").TrimEnd('/');

    /// <summary>Imagem padrão da prévia (public/og-default.png no site), para links sem capa própria.</summary>
    private string DefaultImage => $"{FrontendUrl}/og-default.png";

    private const string SiteDescription = "Cifras, arranjos e repertórios para tocar.";

    [HttpGet("playlists/{id:guid}")]
    public async Task<ContentResult> Playlist(Guid id)
    {
        var p = await _context.Playlists
            .Where(x => x.Id == id && x.Visibility == "public" && !x.IsHidden)
            .Select(x => new
            {
                x.Title,
                x.Description,
                x.Cover,
                Author = x.Author != null ? x.Author.Name : null,
                Songs = x.Tracks
                    .Where(t => t.Music != null && t.Music.Visibility == "public" && !t.Music.IsHidden)
                    .OrderBy(t => t.Position)
                    .Select(t => t.Music!.Title)
                    .Take(6)
                    .ToList(),
                Count = x.Tracks.Count(t => t.Music != null && t.Music.Visibility == "public" && !t.Music.IsHidden),
            })
            .FirstOrDefaultAsync();

        var url = $"{FrontendUrl}/playlists/{id}";
        if (p == null) return Page("Arranjo Fácil", SiteDescription, url, DefaultImage);

        var desc = !string.IsNullOrWhiteSpace(p.Description)
            ? p.Description!
            : $"Repertório com {p.Count} {(p.Count == 1 ? "música" : "músicas")}" + (p.Author != null ? $" por {p.Author}" : "") + ".";
        if (p.Songs.Count > 0) desc += " " + string.Join(", ", p.Songs) + (p.Count > p.Songs.Count ? "…" : "");
        return Page(p.Title, desc, url, AbsoluteImage(p.Cover) ?? DefaultImage);
    }

    [HttpGet("musics/{id:guid}")]
    public async Task<ContentResult> Music(Guid id)
    {
        var m = await _context.Musics
            .Where(x => x.Id == id && x.Visibility == "public" && !x.IsHidden)
            .Select(x => new { x.Title, x.Artist, x.OriginalKey })
            .FirstOrDefaultAsync();

        var url = $"{FrontendUrl}/cifras/{id}";
        if (m == null) return Page("Arranjo Fácil", SiteDescription, url, DefaultImage);

        return Page($"{m.Title} – {m.Artist}", $"Cifra de {m.Title}, de {m.Artist}. Tom original: {m.OriginalKey}. Troque o tom e toque no modo palco.", url, DefaultImage);
    }

    /// <summary>Capas enviadas ao site ficam na própria API ("/api/images/..."); capas externas só se forem https.</summary>
    private string? AbsoluteImage(string? cover)
    {
        if (string.IsNullOrWhiteSpace(cover)) return null;
        if (cover.StartsWith("/api/")) return $"{Request.Scheme}://{Request.Host}{cover}";
        return cover.StartsWith("https://") ? cover : null;
    }

    private ContentResult Page(string title, string description, string url, string? image)
    {
        // Só escapa o que é perigoso em HTML; acentos seguem como estão (a página é UTF-8)
        static string E(string s) => s.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;").Replace("\"", "&quot;").Replace("'", "&#39;");
        if (description.Length > 300) description = description[..297] + "…";

        var img = image == null ? "" : $"<meta property=\"og:image\" content=\"{E(image)}\"><meta name=\"twitter:image\" content=\"{E(image)}\">";
        var html = $"""
            <!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
            <title>{E(title)} · Arranjo Fácil</title>
            <meta name="description" content="{E(description)}">
            <meta property="og:site_name" content="Arranjo Fácil"><meta property="og:type" content="website">
            <meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(description)}">
            <meta property="og:url" content="{E(url)}"><meta property="og:locale" content="pt_BR">
            <meta name="twitter:card" content="{(image == null ? "summary" : "summary_large_image")}">
            <meta name="twitter:title" content="{E(title)}"><meta name="twitter:description" content="{E(description)}">
            {img}
            <meta http-equiv="refresh" content="0; url={E(url)}"></head>
            <body><a href="{E(url)}">{E(title)}</a></body></html>
            """;

        Response.Headers.CacheControl = "public, max-age=300";
        return Content(html, "text/html; charset=utf-8");
    }
}
