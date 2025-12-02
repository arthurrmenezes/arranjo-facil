using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Data;

public class ApplicationDbContext : IdentityDbContext<ApplicationUser>
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
    {
    }

    public DbSet<Music> Musics { get; set; }
    public DbSet<Playlist> Playlists { get; set; }
    public DbSet<FeedPost> FeedPosts { get; set; }
    public DbSet<Comment> Comments { get; set; }
    public DbSet<PostLike> PostLikes { get; set; }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        // User -> Music (Author)
        builder.Entity<ApplicationUser>()
            .HasMany(u => u.Musics)
            .WithOne(m => m.Author)
        .HasForeignKey(m => m.AuthorId)
        .OnDelete(DeleteBehavior.Cascade);

        // User <-> Music (Favorites)
        builder.Entity<ApplicationUser>()
            .HasMany(u => u.FavoriteMusics)
            .WithMany(c => c.FavoritedBy)
            .UsingEntity(j => j.ToTable("UserFavorites"));

        // Playlist <-> Music
        builder.Entity<Playlist>()
            .HasMany(p => p.Musics)
            .WithMany(c => c.Playlists)
            .UsingEntity(j => j.ToTable("PlaylistTracks"));

        // User -> Playlist (Author)
        builder.Entity<ApplicationUser>()
            .HasMany(u => u.Playlists)
            .WithOne(p => p.Author)
            .HasForeignKey(p => p.AuthorId)
            .OnDelete(DeleteBehavior.Cascade);

        // User <-> Playlist (Favorites)
        builder.Entity<ApplicationUser>()
            .HasMany(u => u.FavoritePlaylists)
            .WithMany(p => p.FavoritedBy)
            .UsingEntity(j => j.ToTable("UserPlaylistFavorites"));

        // User <-> User (Followers)
        builder.Entity<ApplicationUser>()
            .HasMany(u => u.Followers)
            .WithMany(u => u.Following)
            .UsingEntity(j => j.ToTable("UserFollows"));

        // FeedPost -> Author
        builder.Entity<FeedPost>()
            .HasOne(f => f.Author)
        .WithMany()
        .HasForeignKey(f => f.AuthorId)
        .OnDelete(DeleteBehavior.Cascade);

        // Comment -> Author
        builder.Entity<Comment>()
            .HasOne(c => c.Author)
            .WithMany()
            .HasForeignKey(c => c.AuthorId)
            .OnDelete(DeleteBehavior.Restrict);
}

}
