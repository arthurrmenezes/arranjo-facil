namespace ArranjoFacil.API.Models;

/// <summary>
/// Imagem enviada pelos usuários (avatar, capa de playlist), guardada no banco.
/// O disco do servidor (Render) é apagado a cada deploy, por isso não usamos arquivos.
/// </summary>
public class StoredImage
{
    public Guid Id { get; set; }
    public byte[] Data { get; set; } = Array.Empty<byte>();
    public string ContentType { get; set; } = "image/webp";
    /// <summary>avatar | cover</summary>
    public string Kind { get; set; } = "avatar";
    public string OwnerId { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
