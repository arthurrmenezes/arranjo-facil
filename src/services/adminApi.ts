import api from './api';

export interface Paged<T> {
    items: T[];
    total: number;
    page: number;
    limit: number;
}

export interface RecentItem {
    id: string;
    title: string;
    subtitle?: string;
    createdAt: string;
}

export interface AdminStats {
    totalUsers: number;
    newUsersLast30Days: number;
    unconfirmedUsers: number;
    blockedUsers: number;
    admins: number;
    totalMusics: number;
    privateMusics: number;
    newMusicsLast30Days: number;
    totalViews: number;
    totalPlaylists: number;
    musicsByCategory: { category: string; count: number }[];
    recentUsers: RecentItem[];
    recentMusics: RecentItem[];
    topMusics: RecentItem[];
}

export interface AdminUser {
    id: string;
    name: string;
    username: string;
    email: string;
    avatar?: string;
    bio?: string;
    emailConfirmed: boolean;
    isAdmin: boolean;
    isBlocked: boolean;
    lockoutEnd?: string;
    hasPassword: boolean;
    banReason?: string;
    warnings: number;
    lastSeenAt?: string;
    lastLoginAt?: string;
    createdAt: string;
    musicsCount: number;
    playlistsCount: number;
    followersCount: number;
    followingCount: number;
}

export interface AdminMusic {
    id: string;
    title: string;
    artist: string;
    content?: string;
    originalKey: string;
    tuning: string;
    category: string;
    visibility: 'public' | 'private';
    isHidden: boolean;
    hiddenReason?: string;
    tags: string[];
    views: number;
    favorites: number;
    playlistsCount: number;
    createdAt: string;
    updatedAt: string;
    authorId: string;
    authorName: string;
    authorUsername?: string;
}

export interface AdminPlaylist {
    id: string;
    title: string;
    description?: string;
    visibility: 'public' | 'private';
    isHidden: boolean;
    hiddenReason?: string;
    favorites: number;
    musicsCount: number;
    createdAt: string;
    updatedAt: string;
    authorId: string;
    authorName: string;
    musics?: { id: string; title: string; artist: string; originalKey: string }[];
}

export type SaveMusic = Pick<AdminMusic, 'title' | 'artist' | 'originalKey' | 'tuning' | 'category' | 'visibility' | 'tags'> & {
    content: string;
    authorId?: string;
};

type Query = Record<string, string | number | undefined>;

const clean = (q: Query) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v !== undefined));

/** Extrai uma mensagem legível de um erro do axios/ASP.NET. */
export const errorMessage = (e: any, fallback = 'Algo deu errado.'): string => {
    const data = e?.response?.data;
    if (typeof data === 'string' && data) return data;
    if (data?.errors) return Object.values(data.errors).flat().join(' ');
    if (Array.isArray(data)) return data.map((x: any) => x.description ?? String(x)).join(' ');
    return data?.title ?? fallback;
};

export const adminApi = {
    stats: () => api.get<AdminStats>('/admin/stats').then(r => r.data),

    users: (q: Query) => api.get<Paged<AdminUser>>('/admin/users', { params: clean(q) }).then(r => r.data),
    user: (id: string) => api.get<AdminUser>(`/admin/users/${id}`).then(r => r.data),
    updateUser: (id: string, data: Pick<AdminUser, 'name' | 'username' | 'email' | 'bio' | 'avatar' | 'emailConfirmed'>) =>
        api.put<AdminUser>(`/admin/users/${id}`, data).then(r => r.data),
    setAdmin: (id: string, isAdmin: boolean) => api.post(`/admin/users/${id}/role`, { isAdmin }),
    block: (id: string, data: { blocked: boolean; days?: number; reason?: string; notifyByEmail?: boolean; hideContent?: boolean }) =>
        api.post(`/admin/users/${id}/block`, data),
    warn: (id: string, reason: string, notifyByEmail = true) => api.post<{ warnings: number }>(`/admin/users/${id}/warn`, { reason, notifyByEmail }).then(r => r.data),
    setPassword: (id: string, newPassword: string) => api.post(`/admin/users/${id}/password`, { newPassword }),
    deleteUser: (id: string) => api.delete(`/admin/users/${id}`),

    musics: (q: Query) => api.get<Paged<AdminMusic>>('/admin/musics', { params: clean(q) }).then(r => r.data),
    music: (id: string) => api.get<AdminMusic>(`/admin/musics/${id}`).then(r => r.data),
    createMusic: (data: SaveMusic) => api.post<AdminMusic>('/admin/musics', data).then(r => r.data),
    updateMusic: (id: string, data: SaveMusic) => api.put<AdminMusic>(`/admin/musics/${id}`, data).then(r => r.data),
    deleteMusic: (id: string) => api.delete(`/admin/musics/${id}`),
    hideMusic: (id: string, hidden: boolean, reason?: string) => api.post(`/admin/musics/${id}/hide`, { hidden, reason }),
    bulkMusics: (ids: string[], action: 'delete' | 'public' | 'private' | 'category', value?: string) =>
        api.post<{ affected: number }>('/admin/musics/bulk', { ids, action, value }).then(r => r.data),

    playlists: (q: Query) => api.get<Paged<AdminPlaylist>>('/admin/playlists', { params: clean(q) }).then(r => r.data),
    playlist: (id: string) => api.get<AdminPlaylist>(`/admin/playlists/${id}`).then(r => r.data),
    updatePlaylist: (id: string, data: { title: string; description?: string; visibility: string; authorId?: string }) =>
        api.put(`/admin/playlists/${id}`, data),
    removePlaylistMusic: (id: string, musicId: string) => api.delete(`/admin/playlists/${id}/musics/${musicId}`),
    deletePlaylist: (id: string) => api.delete(`/admin/playlists/${id}`),
    hidePlaylist: (id: string, hidden: boolean, reason?: string) => api.post(`/admin/playlists/${id}/hide`, { hidden, reason }),

    metrics: (days: number) => api.get<AdminMetrics>('/admin/metrics', { params: { days } }).then(r => r.data),
    reports: (q: Query) => api.get<Paged<AdminReport>>('/admin/reports', { params: clean(q) }).then(r => r.data),
    resolveReport: (id: string, data: { action: ReportAction; note?: string; banDays?: number; notifyByEmail?: boolean; hideAllContent?: boolean }) =>
        api.post(`/admin/reports/${id}/resolve`, data),
    logs: (q: Query) => api.get<Paged<ModerationLog>>('/admin/logs', { params: clean(q) }).then(r => r.data),
};

export type ReportAction = 'dismiss' | 'hide' | 'delete' | 'warn' | 'ban';

export interface AdminReport {
    id: string;
    targetType: 'music' | 'playlist' | 'user';
    targetId: string;
    targetLabel?: string;
    targetExists: boolean;
    targetHidden: boolean;
    ownerId?: string;
    ownerName?: string;
    openReportsOnTarget: number;
    reason: string;
    details?: string;
    status: 'open' | 'resolved' | 'dismissed';
    resolutionNote?: string;
    createdAt: string;
    resolvedAt?: string;
    reporterId?: string;
    reporterName: string;
}

export interface ModerationLog {
    id: number;
    adminId: string;
    adminName: string;
    action: string;
    targetType: string;
    targetId: string;
    targetLabel?: string;
    reason?: string;
    createdAt: string;
}

export interface DailyPoint { date: string; users: number; musics: number; playlists: number; views: number; reports: number }
export interface PeriodCompare { current: number; previous: number }
export interface RankItem { id: string; label: string; sub?: string; value: number }

export interface AdminMetrics {
    days: number;
    series: DailyPoint[];
    newUsers: PeriodCompare;
    newMusics: PeriodCompare;
    newPlaylists: PeriodCompare;
    views: PeriodCompare;
    reports: PeriodCompare;
    dau: number;
    wau: number;
    mau: number;
    totalUsers: number;
    funnel: { signedUp: number; confirmedEmail: number; createdMusic: number; createdPlaylist: number; returnedAfterFirstDay: number };
    retentionBase: number;
    retentionReturned: number;
    topViewed: RankItem[];
    topArtists: RankItem[];
    topContributors: RankItem[];
    categoryViews: RankItem[];
    musicsWithoutViews: number;
    musicsInOutros: number;
    avgMusicsPerAuthor: number;
    openReports: number;
    hiddenContent: number;
    bannedUsers: number;
}
