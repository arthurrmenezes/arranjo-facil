namespace ArranjoFacil.API.Models;

/// <summary>
/// Registro de visualização. Usado para não contar a mesma pessoa várias vezes
/// e para métricas de visualizações por dia.
/// </summary>
public class MusicView
{
    public long Id { get; set; }
    public Guid MusicId { get; set; }
    /// <summary>Id do usuário, ou hash anônimo de IP + navegador.</summary>
    public string ViewerKey { get; set; } = string.Empty;
    public DateTime ViewedAt { get; set; } = DateTime.UtcNow;
}
