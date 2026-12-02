using System.Net.Mail;

namespace ArranjoFacil.API.Services;

/// <summary>Regras de validação de conteúdo compartilhadas entre os controladores.</summary>
public static partial class ContentRules
{
    public const string InvalidVisibilityMessage = "Visibilidade inválida. Use \"public\" ou \"private\".";
    public const string InvalidKeyMessage = "Tom inválido. Use uma nota como C, F#, Bb ou Am.";

    private static readonly HashSet<string> KeyRoots = new(StringComparer.Ordinal)
    {
        "C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B",
    };

    /// <summary>
    /// "public" ou "private" (sem diferenciar maiúsculas nem espaços nas pontas); null para qualquer outro valor.
    /// Antes, qualquer valor desconhecido virava PÚBLICO: errar a grafia de "private" publicava a cifra.
    /// </summary>
    public static string? NormalizeVisibility(string? value)
    {
        var v = value?.Trim().ToLowerInvariant();
        return v is "public" or "private" ? v : null;
    }

    /// <summary>
    /// Tom de uma música: a nota (C, C#, Db, D, ... B) com "m" no fim para tons menores (Am, F#m, Bbm).
    /// Vazio é válido e significa "sem tom definido" (volta ao tom original).
    /// </summary>
    public static bool IsValidKey(string? key)
    {
        if (string.IsNullOrWhiteSpace(key)) return true;
        var k = key.Trim();
        var root = k.EndsWith('m') ? k[..^1] : k;
        return KeyRoots.Contains(root);
    }

    /// <summary>
    /// E-mail com cara de e-mail de verdade: sem espaços, uma única parte local e um domínio com ponto.
    /// Pega "a b@c.com" (o .NET lê isso como nome + endereço) e "usuario@localhost".
    /// </summary>
    public static bool IsValidEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email)) return false;
        var e = email.Trim();
        if (e.Length is < 5 or > 254 || e.Any(c => char.IsWhiteSpace(c) || char.IsControl(c))) return false;
        if (!MailAddress.TryCreate(e, out var parsed) || parsed.Address != e) return false;

        var domain = parsed.Host;
        return domain.Contains('.') && !domain.StartsWith('.') && !domain.EndsWith('.') && !domain.Contains("..");
    }

    public const string InvalidReferenceUrlMessage = "Link de referência inválido. Use um endereço completo, começando com https://.";

    /// <summary>Link de referência: vazio, ou um endereço http(s) completo (nada de "javascript:" e afins).</summary>
    public static bool IsValidReferenceUrl(string? url) =>
        string.IsNullOrWhiteSpace(url)
        || (Uri.TryCreate(url.Trim(), UriKind.Absolute, out var u)
            && (u.Scheme == Uri.UriSchemeHttps || u.Scheme == Uri.UriSchemeHttp)
            && u.Host.Contains('.'));

    public static string? NormalizeReferenceUrl(string? url) => string.IsNullOrWhiteSpace(url) ? null : url.Trim();

    /// <summary>
    /// Tira da cifra os caracteres invisíveis que vêm ao copiar de outros sites (espaço de largura zero, BOM, \r)
    /// e troca o espaço não separável por espaço comum. Com eles "[Refrão]" e as linhas de acordes não eram reconhecidas.
    /// </summary>
    public static string CleanCifraContent(string content) =>
        InvisibleChars().Replace(content, "").Replace('\u00A0', ' ');

    [System.Text.RegularExpressions.GeneratedRegex("[\u200B-\u200D\u2060\uFEFF\r]")]
    private static partial System.Text.RegularExpressions.Regex InvisibleChars();
}
