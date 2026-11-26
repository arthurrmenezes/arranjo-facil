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
    public DbSet<PlaylistTrack> PlaylistTracks { get; set; }
    public DbSet<Report> Reports { get; set; }
    public DbSet<MusicView> MusicViews { get; set; }
    public DbSet<ModerationLog> ModerationLogs { get; set; }
    public DbSet<StoredImage> Images { get; set; }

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

        // Playlist <-> Music, com ordem e tom por música (tabela existente "PlaylistTracks")
        builder.Entity<Playlist>()
            .HasMany(p => p.Musics)
            .WithMany(c => c.Playlists)
            .UsingEntity<PlaylistTrack>(
                r => r.HasOne(t => t.Music).WithMany().HasForeignKey(t => t.MusicId).OnDelete(DeleteBehavior.Cascade),
                l => l.HasOne(t => t.Playlist).WithMany(p => p.Tracks).HasForeignKey(t => t.PlaylistId).OnDelete(DeleteBehavior.Cascade),
                j =>
                {
                    j.ToTable("PlaylistTracks");
                    j.HasKey(t => new { t.MusicId, t.PlaylistId });
                    j.Property(t => t.MusicId).HasColumnName("MusicsId");
                    j.Property(t => t.PlaylistId).HasColumnName("PlaylistsId");
                    j.Property(t => t.Key).HasMaxLength(8);
                    j.HasIndex(t => new { t.PlaylistId, t.Position });
                });

        // Denúncias
        builder.Entity<Report>(e =>
        {
            e.HasIndex(r => new { r.Status, r.CreatedAt });
            e.HasIndex(r => new { r.TargetType, r.TargetId });
            e.HasOne(r => r.Reporter).WithMany().HasForeignKey(r => r.ReporterId).OnDelete(DeleteBehavior.SetNull);
        });

        // Visualizações
        builder.Entity<MusicView>(e =>
        {
            e.HasIndex(v => new { v.MusicId, v.ViewerKey, v.ViewedAt });
            e.HasIndex(v => v.ViewedAt);
            e.HasOne<Music>().WithMany().HasForeignKey(v => v.MusicId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<ModerationLog>().HasIndex(l => l.CreatedAt);
        builder.Entity<StoredImage>(e => { e.ToTable("Images"); e.HasIndex(i => new { i.OwnerId, i.CreatedAt }); });
        builder.Entity<ApplicationUser>().HasIndex(u => u.CreatedAt);
        builder.Entity<ApplicationUser>().HasIndex(u => u.LastSeenAt);
        builder.Entity<Music>().HasIndex(m => m.CreatedAt);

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
    }
}
