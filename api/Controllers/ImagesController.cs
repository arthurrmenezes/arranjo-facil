using ArranjoFacil.API.Data;
using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Controllers;

[ApiController]
[Route("api/images")]
public class ImagesController : ControllerBase
{
    public const int MaxBytes = 1024 * 1024; // 1 MB (o front reduz para ~50 KB antes de enviar)
    private const string PathPrefix = "/api/images/";

    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;

    public ImagesController(ApplicationDbContext context, UserManager<ApplicationUser> userManager)
    {
        _context = context;
        _userManager = userManager;
    }

    /// <summary>True se a URL aponta para uma imagem servida por esta API.</summary>
    public static bool IsOwnImageUrl(string url) =>
        url.StartsWith(PathPrefix) && Guid.TryParse(url[PathPrefix.Length..], out _);

    /// <summary>
    /// Apaga do banco uma imagem do site que deixou de ser usada (foto ou capa trocada/removida).
    /// Só apaga se nenhum perfil ou playlist ainda apontar para ela.
    /// </summary>
    public static async Task DeleteIfUnusedAsync(ApplicationDbContext db, string? url)
    {
        if (string.IsNullOrEmpty(url) || !IsOwnImageUrl(url)) return;
        var id = Guid.Parse(url[PathPrefix.Length..]);
        var inUse = await db.Users.AnyAsync(u => u.Avatar == url) || await db.Playlists.AnyAsync(p => p.Cover == url);
        if (!inUse) await db.Images.Where(i => i.Id == id).ExecuteDeleteAsync();
    }

    /// <summary>
    /// True se a URL é de uma imagem deste site enviada pelo usuário informado.
    /// Impede usar como avatar/capa a imagem que outra pessoa enviou.
    /// </summary>
    public static async Task<bool> IsImageOwnedByAsync(ApplicationDbContext db, string url, string userId)
    {
        if (!url.StartsWith(PathPrefix) || !Guid.TryParse(url[PathPrefix.Length..], out var id)) return false;
        return await db.Images.AnyAsync(i => i.Id == id && i.OwnerId == userId);
    }

    [HttpPost]
    [Authorize]
    [EnableRateLimiting("write")]
    [RequestSizeLimit(MaxBytes + 64 * 1024)]
    public async Task<IActionResult> Upload(IFormFile file, [FromForm] string kind = "avatar")
    {
        if (file == null || file.Length == 0) return BadRequest("Nenhuma imagem enviada.");
        if (file.Length > MaxBytes) return BadRequest("Imagem muito grande (máx. 1 MB).");
        if (kind is not ("avatar" or "cover")) return BadRequest("Tipo inválido.");

        using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        var bytes = ms.ToArray();

        // Confere o conteúdo real (não confia na extensão/Content-Type enviados)
        var contentType = DetectImageType(bytes);
        if (contentType == null) return BadRequest("Formato não suportado. Use JPG, PNG ou WebP.");

        // Evita "bombas" de imagem: arquivo pequeno que declara dimensões enormes
        var size = ReadDimensions(bytes, contentType);
        if (size == null) return BadRequest("Não foi possível ler a imagem.");
        if (size.Value.w > MaxSide || size.Value.h > MaxSide || size.Value.w < 16 || size.Value.h < 16)
            return BadRequest($"Dimensões inválidas (máx. {MaxSide}×{MaxSide} pixels).");

        var userId = _userManager.GetUserId(User)!;

        // Limite simples anti-abuso: 30 uploads por dia por usuário
        var since = DateTime.UtcNow.AddDays(-1);
        if (await _context.Images.CountAsync(i => i.OwnerId == userId && i.CreatedAt >= since) >= 30)
            return StatusCode(429, "Limite diário de envio de imagens atingido.");

        var image = new StoredImage { Id = Guid.NewGuid(), Data = bytes, ContentType = contentType, Kind = kind, OwnerId = userId };
        _context.Images.Add(image);
        await _context.SaveChangesAsync();

        return Ok(new { url = PathPrefix + image.Id });
    }

    [HttpGet("{id:guid}")]
    [ResponseCache(Duration = 31536000, Location = ResponseCacheLocation.Any)] // imutável: id novo a cada envio
    public async Task<IActionResult> Get(Guid id)
    {
        var img = await _context.Images.AsNoTracking()
            .Where(i => i.Id == id)
            .Select(i => new { i.Data, i.ContentType })
            .FirstOrDefaultAsync();
        if (img == null) return NotFound();
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(img.Data, img.ContentType);
    }

    /// <summary>O front envia 512×512; aceitamos até 2048 para folga.</summary>
    private const int MaxSide = 2048;

    /// <summary>Lê largura/altura do cabeçalho do arquivo, sem decodificar a imagem.</summary>
    private static (int w, int h)? ReadDimensions(byte[] b, string type)
    {
        try
        {
            switch (type)
            {
                case "image/png": // IHDR: largura/altura big-endian nos bytes 16..23
                    if (b.Length < 24) return null;
                    return ((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]);

                case "image/jpeg": // procura o marcador SOFn
                    var i = 2;
                    while (i + 9 < b.Length)
                    {
                        if (b[i] != 0xFF) { i++; continue; }
                        var marker = b[i + 1];
                        if (marker is >= 0xC0 and <= 0xCF and not 0xC4 and not 0xC8 and not 0xCC)
                            return ((b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]);
                        var len = (b[i + 2] << 8) | b[i + 3];
                        if (len < 2) return null;
                        i += 2 + len;
                    }
                    return null;

                case "image/webp":
                    if (b.Length < 30) return null;
                    var chunk = System.Text.Encoding.ASCII.GetString(b, 12, 4);
                    return chunk switch
                    {
                        "VP8X" => (1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16))),
                        "VP8 " => ((b[26] | (b[27] << 8)) & 0x3FFF, (b[28] | (b[29] << 8)) & 0x3FFF),
                        "VP8L" => (1 + (b[21] | ((b[22] & 0x3F) << 8)), 1 + (((b[22] & 0xC0) >> 6) | (b[23] << 2) | ((b[24] & 0x0F) << 10))),
                        _ => null,
                    };
            }
        }
        catch (IndexOutOfRangeException) { }
        return null;
    }

    private static string? DetectImageType(byte[] b)
    {
        if (b.Length >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return "image/jpeg";
        if (b.Length >= 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47) return "image/png";
        if (b.Length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "image/webp";
        return null;
    }
}
