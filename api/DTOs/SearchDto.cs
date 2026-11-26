namespace ArranjoFacil.API.DTOs;

public class SearchResponseDto
{
    public List<MusicDto> Musics { get; set; } = new();
    public List<PlaylistDto> Playlists { get; set; } = new();
    public List<UserDto> Users { get; set; } = new();
}
