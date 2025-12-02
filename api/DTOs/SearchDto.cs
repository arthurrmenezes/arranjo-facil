using ArranjoFacil.API.Models;

namespace ArranjoFacil.API.DTOs;

public class SearchResponseDto
{
    public List<Music> Musics { get; set; } = new();
    public List<Playlist> Playlists { get; set; } = new();
    public List<UserDto> Users { get; set; } = new();
}
