export type UserRole = 'user' | 'admin';

export interface User {
    id: string;
    name: string;
    username: string;
    email: string;
    avatar?: string;
    bio?: string;
    followers: number;
    following: number;
    role: UserRole;
    favorites: string[]; // Array of Cifra IDs
    createdAt: string;
    isFollowing?: boolean;
}

export type CifraVisibility = 'public' | 'private';

export interface Cifra {
    id: string;
    title: string;
    artist: string;
    authorId: string;
    author?: User;
    visibility: CifraVisibility;
    originalKey: string;
    tuning: string;
    category: string;
    content: string; // The raw chord content
    tags: string[];
    likes: number;
    favorites: number;
    views: number;
    createdAt: string;
    updatedAt: string;
}

export interface Playlist {
    id: string;
    title: string;
    description?: string;
    authorId: string;
    author?: User;
    cover?: string;
    musics: Cifra[]; // Array of Cifra objects
    visibility: CifraVisibility;
    likes: number;
    favorites: number;
    favoritedBy?: User[];
    createdAt: string;
    updatedAt: string;
}

export interface FeedPost {
    id: string;
    authorId: string;
    content: string;
    mediaUrl?: string;
    mediaType?: 'image' | 'video' | 'audio';
    relatedCifraId?: string;
    relatedPlaylistId?: string;
    likes: number;
    comments: number;
    createdAt: string;
}

export interface Comment {
    id: string;
    authorId: string;
    content: string;
    createdAt: string;
}

export interface SearchResults {
    musics: Cifra[];
    playlists: Playlist[];
    users: User[];
}
