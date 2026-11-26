namespace ArranjoFacil.API.Models;

/// <summary>
/// Música dentro de uma playlist: guarda a ordem (Position) e o tom escolhido para o repertório (Key).
/// Mapeada na tabela já existente "PlaylistTracks".
/// </summary>
public class PlaylistTrack
{
    public Guid PlaylistId { get; set; }
    public Playlist? Playlist { get; set; }

    public Guid MusicId { get; set; }
    public Music? Music { get; set; }

    public int Position { get; set; }

    /// <summary>Tom em que a música será tocada nesta playlist; nulo = tom original.</summary>
    public string? Key { get; set; }

    public DateTime AddedAt { get; set; } = DateTime.UtcNow;
}
