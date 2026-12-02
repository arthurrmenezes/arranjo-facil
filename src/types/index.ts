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
    /** false = entrou só com o Google e ainda não criou senha */
    hasPassword?: boolean;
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
    /** Casa do capotraste com que os acordes escritos são tocados (0 = sem capo) */
    capo?: number;
    /** Andamento, para o metrônomo do modo palco */
    bpm?: number | null;
    /** Link para ouvir a música (YouTube, Spotify...) */
    referenceUrl?: string | null;
    tags: string[];
    likes: number;
    favorites: number;
    views: number;
    isHidden?: boolean;
    hiddenReason?: string;
    /** Só na busca: o verso da letra que contém o trecho buscado */
    snippet?: string | null;
    /** Só quando a música vem dentro de uma playlist */
    position?: number;
    playlistKey?: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface Playlist {
    id: string;
    title: string;
    description?: string;
    cover?: string;
    authorId: string;
    author?: User;
    musics?: Cifra[];
    musicsCount?: number;
    musicIds?: string[];
    visibility: 'public' | 'private';
    favorites: number;
    favoritedBy?: User[];
    createdAt: string;
    updatedAt: string;
}

export interface SearchResults {
    musics: Cifra[];
    playlists: Playlist[];
    users: User[];
}
