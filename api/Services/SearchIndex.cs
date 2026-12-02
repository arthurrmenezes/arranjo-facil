using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ArranjoFacil.API.Models;

namespace ArranjoFacil.API.Services;

/// <summary>
/// Texto de busca: tudo em minúsculas e sem acento, para "nao" achar "Não" e "cafe" achar "Café".
/// As músicas também guardam a LETRA (sem os acordes), então dá para buscar pelo verso que a pessoa lembra.
/// O texto fica numa coluna própria (SearchText), mantida sozinha pelo ApplicationDbContext ao salvar.
/// </summary>
public static partial class SearchIndex
{
    /// <summary>Limite do texto guardado por música (letras muito longas não precisam entrar inteiras).</summary>
    public const int MaxLength = 20000;

    /// <summary>Minúsculas, sem acentos e com espaços simples. "Ação  de GRAÇAS" vira "acao de gracas".</summary>
    public static string Fold(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return "";
        var decomposed = text.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        var lastWasSpace = true;
        foreach (var ch in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) == UnicodeCategory.NonSpacingMark) continue;
            if (char.IsWhiteSpace(ch))
            {
                if (!lastWasSpace) sb.Append(' ');
                lastWasSpace = true;
                continue;
            }
            sb.Append(char.ToLowerInvariant(ch));
            lastWasSpace = false;
        }
        return sb.ToString().TrimEnd();
    }

    // Acorde: C, Am, F#m7, D7M(9), Bm7/A, Gsus4... (mesma ideia do site, em src/lib/musicUtils.ts)
    [GeneratedRegex(@"^[A-G][#b]?(?:m(?!aj)|maj|M|dim|aug|sus|add|º|°|ø|\+|-|[0-9]|\((?:(?:add|sus|maj|M)?[#b+-]?[0-9]{1,2}[+-]?[,/]?)+\)|[#b](?=[0-9])|/[0-9]{1,2}(?![0-9]))*(?:/[A-G][#b]?)?$")]
    private static partial Regex ChordRegex();

    // Acordes no meio da letra ("Noite [G]feliz") e rótulos de seção ("[Refrão]")
    [GeneratedRegex(@"\[[^\]\r\n]*\]")]
    private static partial Regex BracketRegex();

    // Marcas que podem aparecer numa linha de acordes: | || -- % x2 (2x) ( ) e rótulos "Intro:", "Solo:"
    [GeneratedRegex(@"^(\||\|\||-+|%|\(|\)|\(?\d+x\)?|\(?x\d+\)?|(intro|introdução|introducao|solo|final|riff|refrão|refrao|ponte|interlúdio|interludio|base|dedilhado|passagem|pré-refrão|pre-refrao|coda|outro|verso|ref):)$", RegexOptions.IgnoreCase)]
    private static partial Regex ChordFillerRegex();

    // Caminho do baixo entre parênteses: "(D-D-C#-C)"
    [GeneratedRegex(@"^\([A-G][#b]?(?:-[A-G][#b]?)+\)$")]
    private static partial Regex BassWalkRegex();

    // Acorde, também com parêntese grudado de um lado: "(B", "C)" (mesma regra do site)
    private static bool IsChordToken(string t)
    {
        if (ChordRegex().IsMatch(t) || BassWalkRegex().IsMatch(t)) return true;
        var core = t;
        if (core.StartsWith('(')) core = core[1..];
        if (ChordRegex().IsMatch(core)) return true;
        if (t.EndsWith(')') && ChordRegex().IsMatch(t[..^1])) return true;
        return core.EndsWith(')') && core.Length > 1 && ChordRegex().IsMatch(core[..^1]);
    }

    private static bool IsChordLine(string line)
    {
        var tokens = line.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        if (tokens.Length == 0) return false;
        var chords = 0;
        foreach (var t in tokens)
        {
            if (IsChordToken(t)) chords++;
            else if (!ChordFillerRegex().IsMatch(t) && !(t.StartsWith('[') && t.EndsWith(']'))) return false;
        }
        return chords > 0;
    }

    /// <summary>
    /// As linhas da letra, sem os acordes: tira as linhas só de acordes e os acordes entre colchetes.
    /// Assim, buscar "Am" não acha todas as cifras que têm esse acorde.
    /// </summary>
    public static IEnumerable<string> LyricLines(string? content)
    {
        if (string.IsNullOrWhiteSpace(content)) yield break;
        foreach (var raw in content.Split('\n'))
        {
            var line = raw.TrimEnd('\r');
            if (string.IsNullOrWhiteSpace(line) || IsChordLine(line)) continue;
            line = BracketRegex().Replace(line, "").Trim();
            if (line.Length > 0) yield return line;
        }
    }

    public static string ForMusic(Music m)
    {
        var text = string.Join(' ', new[]
        {
            m.Title, m.Artist, m.Category, string.Join(' ', m.Tags ?? new List<string>()),
            string.Join(' ', LyricLines(m.Content)),
        });
        var folded = Fold(text);
        return folded.Length > MaxLength ? folded[..MaxLength] : folded;
    }

    public static string ForPlaylist(Playlist p) => Fold($"{p.Title} {p.Description}");

    /// <summary>A linha da letra que contém o trecho buscado (o texto original, com acento), para mostrar nos resultados.</summary>
    public static string? Snippet(string? content, string foldedQuery)
    {
        if (string.IsNullOrEmpty(foldedQuery)) return null;
        foreach (var line in LyricLines(content))
        {
            if (!Fold(line).Contains(foldedQuery, StringComparison.Ordinal)) continue;
            return line.Length <= 140 ? line : line[..137] + "…";
        }
        return null;
    }

    /// <summary>Verdadeiro se o título ou o artista já contém o trecho (resultado mais relevante que um verso).</summary>
    public static bool MatchesTitleOrArtist(Music m, string foldedQuery) =>
        Fold($"{m.Title} {m.Artist}").Contains(foldedQuery, StringComparison.Ordinal);
}
