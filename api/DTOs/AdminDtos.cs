using System.ComponentModel.DataAnnotations;

namespace ArranjoFacil.API.DTOs;

public class PagedResult<T>
{
    public List<T> Items { get; set; } = new();
    public int Total { get; set; }
    public int Page { get; set; }
    public int Limit { get; set; }
}

public class CategoryCountDto
{
    public string Category { get; set; } = string.Empty;
    public int Count { get; set; }
}

public class RecentItemDto
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? Subtitle { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class AdminStatsDto
{
    public int TotalUsers { get; set; }
    public int NewUsersLast30Days { get; set; }
    public int UnconfirmedUsers { get; set; }
    public int BlockedUsers { get; set; }
    public int Admins { get; set; }
    public int TotalMusics { get; set; }
    public int PrivateMusics { get; set; }
    public int NewMusicsLast30Days { get; set; }
    public long TotalViews { get; set; }
    public int TotalPlaylists { get; set; }
    public List<CategoryCountDto> MusicsByCategory { get; set; } = new();
    public List<RecentItemDto> RecentUsers { get; set; } = new();
    public List<RecentItemDto> RecentMusics { get; set; } = new();
    public List<RecentItemDto> TopMusics { get; set; } = new();
}

public class AdminUserDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Avatar { get; set; }
    public string? Bio { get; set; }
    public bool EmailConfirmed { get; set; }
    public bool IsAdmin { get; set; }
    public bool IsBlocked { get; set; }
    public DateTimeOffset? LockoutEnd { get; set; }
    public bool HasPassword { get; set; }
    public string? BanReason { get; set; }
    public int Warnings { get; set; }
    public DateTime? LastSeenAt { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public int MusicsCount { get; set; }
    public int PlaylistsCount { get; set; }
    public int FollowersCount { get; set; }
    public int FollowingCount { get; set; }
}

public class AdminUpdateUserDto
{
    public string Name { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Bio { get; set; }
    public string? Avatar { get; set; }
    public bool EmailConfirmed { get; set; }
}

public class SetAdminDto
{
    public bool IsAdmin { get; set; }
}

public class BlockUserDto
{
    public bool Blocked { get; set; }
    /// <summary>Dias de bloqueio; nulo ou 0 = indefinido.</summary>
    public int? Days { get; set; }
    public string? Reason { get; set; }
    public bool NotifyByEmail { get; set; } = true;
    /// <summary>Oculta todas as cifras/playlists do usuário (spam/bots).</summary>
    public bool HideContent { get; set; }
}

public class AdminSetPasswordDto
{
    [Required, MinLength(6)]
    public string NewPassword { get; set; } = string.Empty;
}

public class AdminMusicDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Artist { get; set; } = string.Empty;
    public string? Content { get; set; }
    public string OriginalKey { get; set; } = string.Empty;
    public string Tuning { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Visibility { get; set; } = string.Empty;
    public bool IsHidden { get; set; }
    public string? HiddenReason { get; set; }
    public List<string> Tags { get; set; } = new();
    public int Capo { get; set; }
    public int? Bpm { get; set; }
    public string? ReferenceUrl { get; set; }
    public int Views { get; set; }
    public int Favorites { get; set; }
    public int PlaylistsCount { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public string AuthorId { get; set; } = string.Empty;
    public string AuthorName { get; set; } = string.Empty;
    public string? AuthorUsername { get; set; }
}

public class AdminSaveMusicDto
{
    [Required] public string Title { get; set; } = string.Empty;
    [Required] public string Artist { get; set; } = string.Empty;
    [Required] public string Content { get; set; } = string.Empty;
    public string OriginalKey { get; set; } = "C";
    public string Tuning { get; set; } = "E A D G B E";
    public string Category { get; set; } = "Outros";
    public string Visibility { get; set; } = "public";
    public List<string>? Tags { get; set; }
    [Range(0, 11)] public int Capo { get; set; }
    [Range(30, 300)] public int? Bpm { get; set; }
    [MaxLength(500)] public string? ReferenceUrl { get; set; }
    /// <summary>Opcional: transfere a autoria. Vazio = mantém (ou admin atual na criação).</summary>
    public string? AuthorId { get; set; }
}

public class BulkActionDto
{
    public List<Guid> Ids { get; set; } = new();
    /// <summary>delete | public | private | category</summary>
    public string Action { get; set; } = string.Empty;
    public string? Value { get; set; }
}

public class PlaylistMusicItemDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Artist { get; set; } = string.Empty;
    public string OriginalKey { get; set; } = string.Empty;
}

public class AdminPlaylistDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string Visibility { get; set; } = string.Empty;
    public bool IsHidden { get; set; }
    public string? HiddenReason { get; set; }
    public int Favorites { get; set; }
    public int MusicsCount { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public string AuthorId { get; set; } = string.Empty;
    public string AuthorName { get; set; } = string.Empty;
    public List<PlaylistMusicItemDto>? Musics { get; set; }
}

public class AdminSavePlaylistDto
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string Visibility { get; set; } = "public";
    public string? AuthorId { get; set; }
    /// <summary>Remove a capa (moderação).</summary>
    public bool RemoveCover { get; set; }
}

// ───────── Moderação ─────────

public class WarnUserDto
{
    public string Reason { get; set; } = string.Empty;
    public bool NotifyByEmail { get; set; } = true;
}

public class HideContentDto
{
    public bool Hidden { get; set; } = true;
    public string? Reason { get; set; }
}

public class AdminReportDto
{
    public Guid Id { get; set; }
    public string TargetType { get; set; } = string.Empty;
    public string TargetId { get; set; } = string.Empty;
    public string? TargetLabel { get; set; }
    public bool TargetExists { get; set; }
    public bool TargetHidden { get; set; }
    public string? OwnerId { get; set; }
    public string? OwnerName { get; set; }
    public int OpenReportsOnTarget { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string? Details { get; set; }
    public string Status { get; set; } = string.Empty;
    public string? ResolutionNote { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public string? ReporterId { get; set; }
    public string ReporterName { get; set; } = string.Empty;
}

public class ResolveReportDto
{
    /// <summary>dismiss | hide | delete | warn | ban</summary>
    public string Action { get; set; } = string.Empty;
    public string? Note { get; set; }
    public int? BanDays { get; set; }
    public bool NotifyByEmail { get; set; } = true;
    public bool HideAllContent { get; set; }
}

// ───────── Métricas ─────────

public class DailyPointDto
{
    public string Date { get; set; } = string.Empty;
    public int Users { get; set; }
    public int Musics { get; set; }
    public int Playlists { get; set; }
    public int Views { get; set; }
    public int Reports { get; set; }
}

public class PeriodCompareDto
{
    public int Current { get; set; }
    public int Previous { get; set; }
}

public class FunnelDto
{
    public int SignedUp { get; set; }
    public int ConfirmedEmail { get; set; }
    public int CreatedMusic { get; set; }
    public int CreatedPlaylist { get; set; }
    public int ReturnedAfterFirstDay { get; set; }
}

public class RankItemDto
{
    public string Id { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string? Sub { get; set; }
    public int Value { get; set; }
}

public class AdminMetricsDto
{
    public int Days { get; set; }
    public List<DailyPointDto> Series { get; set; } = new();
    public PeriodCompareDto NewUsers { get; set; } = new();
    public PeriodCompareDto NewMusics { get; set; } = new();
    public PeriodCompareDto NewPlaylists { get; set; } = new();
    public PeriodCompareDto Views { get; set; } = new();
    public PeriodCompareDto Reports { get; set; } = new();
    public int Dau { get; set; }
    public int Wau { get; set; }
    public int Mau { get; set; }
    public int TotalUsers { get; set; }
    public FunnelDto Funnel { get; set; } = new();
    public int RetentionBase { get; set; }
    public int RetentionReturned { get; set; }
    public List<RankItemDto> TopViewed { get; set; } = new();
    public List<RankItemDto> TopArtists { get; set; } = new();
    public List<RankItemDto> TopContributors { get; set; } = new();
    public List<RankItemDto> CategoryViews { get; set; } = new();
    public int MusicsWithoutViews { get; set; }
    public int MusicsInOutros { get; set; }
    public double AvgMusicsPerAuthor { get; set; }
    public int OpenReports { get; set; }
    public int HiddenContent { get; set; }
    public int BannedUsers { get; set; }
}
