using System.ComponentModel.DataAnnotations;

namespace ArranjoFacil.API.Models;

public class UpdatePlaylistDto
{
    [Required]
    public string Title { get; set; } = string.Empty;

    public string? Description { get; set; }

    [Required]
    public string Visibility { get; set; } = "public";
}
