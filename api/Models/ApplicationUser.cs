using Microsoft.AspNetCore.Identity;

namespace ArranjoFacil.API.Models;

public class ApplicationUser : IdentityUser
{
    public string Name { get; set; } = string.Empty;
    public string? Bio { get; set; }
    public string? Avatar { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string? RefreshToken { get; set; }
    public DateTime? RefreshTokenExpiryTime { get; set; }
    public DateTime? LastUsernameChangeDate { get; set; }

    // Navigation properties
    public virtual ICollection<Music> Musics { get; set; } = new List<Music>();
    public virtual ICollection<Playlist> Playlists { get; set; } = new List<Playlist>();
    public virtual ICollection<Playlist> FavoritePlaylists { get; set; } = new List<Playlist>();
    public virtual ICollection<Music> FavoriteMusics { get; set; } = new List<Music>();
    public virtual ICollection<ApplicationUser> Following { get; set; } = new List<ApplicationUser>();
    public virtual ICollection<ApplicationUser> Followers { get; set; } = new List<ApplicationUser>();
}
