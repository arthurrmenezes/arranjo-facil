namespace ArranjoFacil.API.Models;

/// <summary>Histórico de ações de moderação (quem fez o quê, em quem e por quê).</summary>
public class ModerationLog
{
    public long Id { get; set; }
    public string AdminId { get; set; } = string.Empty;
    public string AdminName { get; set; } = string.Empty;
    /// <summary>ban, unban, warn, hide, unhide, delete, role, password, edit, report_resolve...</summary>
    public string Action { get; set; } = string.Empty;
    public string TargetType { get; set; } = string.Empty;
    public string TargetId { get; set; } = string.Empty;
    public string? TargetLabel { get; set; }
    public string? Reason { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
