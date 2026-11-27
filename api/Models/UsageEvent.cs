namespace ArranjoFacil.API.Models;

/// <summary>
/// Registro de que uma conta criou algo (cifra ou playlist). Serve para o limite diário: conta o que foi CRIADO nas
/// últimas 24 horas, mesmo que a pessoa apague depois. Sem isso, criar e apagar em sequência nunca atingiria o limite.
/// Registros com mais de 3 dias são apagados sozinhos.
/// </summary>
public class UsageEvent
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string UserId { get; set; } = string.Empty;
    /// <summary>"music" ou "playlist".</summary>
    public string Kind { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
