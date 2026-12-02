import { create } from 'zustand';
import { saveOfflinePlaylist, getOfflinePlaylist, saveOfflineCifra, getOfflineCifra, clearOffline, claimOfflineFor, isNetworkError } from '../lib/offline';
import api from '../services/api';
import type { User, Cifra, Playlist, SearchResults } from '../types';
import { errorStatus, errorText } from '../lib/errors';
import { loadCachedUser, saveCachedUser } from '../lib/session';

// Quem estava logado neste aparelho: o site já abre logado ao recarregar, enquanto a API confirma
const cachedUser = loadCachedUser();

/** Filtros enviados como query string nas listas (busca, categoria, página...). */
type QueryParams = Record<string, string | number | boolean | undefined>;

interface AppState {
    // User Session
    currentUser: User | null;
    isAuthenticated: boolean;
    isAuthChecking: boolean;
    isLoading: boolean;
    error: string | null;

    login: (token: string, refreshToken: string, user: User) => void;
    loginWithGoogle: (token: string) => Promise<void>;
    logout: () => void;
    checkAuth: () => Promise<void>;

    // Data
    users: User[];
    topUsers: User[];
    cifras: Cifra[];
    playlists: Playlist[];

    // Fetch Actions
    fetchCifras: (params?: QueryParams) => Promise<void>;
    fetchCifra: (id: string) => Promise<void>;
    fetchPlaylists: (params?: QueryParams) => Promise<void>;
    fetchPlaylist: (id: string) => Promise<void>;
    fetchUser: (id: string) => Promise<User | null>;
    fetchUsers: (params?: QueryParams) => Promise<void>;

    // Cifra Actions
    addCifra: (cifra: Omit<Cifra, 'id' | 'createdAt' | 'updatedAt' | 'likes' | 'favorites'>) => Promise<Cifra>;
    updateCifra: (id: string, data: Partial<Cifra>) => Promise<void>;
    deleteCifra: (id: string) => Promise<void>;
    toggleFavoriteCifra: (cifraId: string) => Promise<void>;

    // Playlist Actions
    createPlaylist: (playlist: Omit<Playlist, 'id' | 'createdAt' | 'updatedAt' | 'likes'>) => Promise<Playlist>;
    updatePlaylist: (id: string, data: Partial<Playlist>) => Promise<void>;
    addToPlaylist: (playlistId: string, cifraId: string) => Promise<void>;
    removeFromPlaylist: (playlistId: string, cifraId: string) => Promise<void>;
    deletePlaylist: (id: string) => Promise<void>;
    reorderPlaylist: (playlistId: string, musicIds: string[]) => Promise<void>;
    setTrackKey: (playlistId: string, musicId: string, key: string | null) => Promise<void>;
    toggleFavoritePlaylist: (playlistId: string) => Promise<void>;
    // User Actions
    updateProfile: (data: Partial<User>) => Promise<void>;
    deleteAccount: () => Promise<void>;
    toggleFollow: (userId: string) => Promise<void>;
    forgotPassword: (email: string) => Promise<void>;
    resetPassword: (email: string, token: string, newPassword: string) => Promise<void>;
    confirmEmail: (userId: string, token: string) => Promise<void>;
    resendConfirmationEmail: (email: string) => Promise<void>;

    // Search Actions
    searchResults: SearchResults;
    searchGlobal: (query: string) => Promise<void>;

    // User Connections
    userConnections: { followers: User[]; following: User[] };
    fetchUserFollowing: (userId: string) => Promise<void>;
    fetchUserFollowers: (userId: string) => Promise<void>;
}

// Número da última listagem pedida: ao digitar rápido, uma resposta antiga que chega
// depois da nova não pode sobrescrever o resultado (a lista "voltava" para a busca anterior).
let cifrasRequest = 0;
let playlistsRequest = 0;

export const useStore = create<AppState>((set, get) => ({
    // Initial State
    currentUser: cachedUser,
    isAuthenticated: !!cachedUser,
    isAuthChecking: true,
    isLoading: false,
    error: null,
    users: [],
    topUsers: [],
    cifras: [],
    playlists: [],
    searchResults: { musics: [], playlists: [], users: [] },
    userConnections: { followers: [], following: [], },

    // Search Actions
    searchGlobal: async (query: string) => {
        set({ isLoading: true });
        try {
            const response = await api.get('/search', { params: { q: query } });
            set({ searchResults: response.data });
        } catch (error) {
            console.error('Error searching:', error);
        } finally {
            set({ isLoading: false });
        }
    },

    // Session Actions
    login: (token, refreshToken, user) => {
        claimOfflineFor(user.id); // cópias offline de outra conta não passam para esta
        localStorage.setItem('token', token);
        localStorage.setItem('refreshToken', refreshToken);
        set({ currentUser: user, isAuthenticated: true });
    },
    loginWithGoogle: async (token) => {
        try {
            const response = await api.post('/auth/google', { token });
            const { token: jwt, refreshToken, user } = response.data;
            claimOfflineFor(user.id);
            localStorage.setItem('token', jwt);
            localStorage.setItem('refreshToken', refreshToken);
            set({ currentUser: user, isAuthenticated: true });
        } catch (error) {
            console.error('Error logging in with Google:', error);
            throw error;
        }
    },
    logout: () => {
        // Encerra a sessão deste aparelho no servidor (sem esperar a resposta)
        const refreshToken = localStorage.getItem('refreshToken');
        if (refreshToken) api.post('/auth/logout', { refreshToken }).catch(() => { /* já saiu localmente */ });
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        clearOffline(); // não deixa músicas e playlists salvas no aparelho
        set({ currentUser: null, isAuthenticated: false });
    },
    checkAuth: async () => {
        const token = localStorage.getItem('token');
        if (!token) {
            set({ isAuthenticated: false, currentUser: null, isAuthChecking: false });
            return;
        }
        try {
            const response = await api.get('/auth/me');
            claimOfflineFor(response.data.id);
            set({ currentUser: response.data, isAuthenticated: true });
        } catch (error) {
            // Só sai da conta se o servidor recusou a sessão. Falha de rede (API acordando,
            // internet ruim) não pode deslogar ninguém.
            const status = errorStatus(error);
            if (status === 401 || status === 403) {
                localStorage.removeItem('token');
                localStorage.removeItem('refreshToken');
                clearOffline();
                set({ isAuthenticated: false, currentUser: null });
            }
        } finally {
            set({ isAuthChecking: false });
        }
    },

    // Fetch Actions
    fetchCifras: async (params?: QueryParams) => {
        const request = ++cifrasRequest;
        set({ isLoading: true });
        try {
            const response = await api.get('/musics', { params });
            if (request === cifrasRequest) set({ cifras: Array.isArray(response.data) ? response.data : [] });
        } catch (error) {
            console.error('Error fetching cifras:', error);
        } finally {
            if (request === cifrasRequest) set({ isLoading: false });
        }
    },
    fetchCifra: async (id: string) => {
        set({ isLoading: true, error: null });
        try {
            const response = await api.get(`/musics/${id}`);
            saveOfflineCifra(response.data);
            set((state) => {
                const exists = state.cifras.find(c => c.id === id);
                if (exists) {
                    return { cifras: state.cifras.map(c => c.id === id ? response.data : c) };
                }
                return { cifras: [...state.cifras, response.data] };
            });
        } catch (error) {
            console.error('Error fetching cifra:', error);
            // Sem internet: usa a última cópia guardada neste aparelho
            const offline = isNetworkError(error) ? getOfflineCifra(id) : null;
            if (offline) {
                set((state) => ({ cifras: state.cifras.some(c => c.id === id) ? state.cifras.map(c => c.id === id ? offline : c) : [...state.cifras, offline] }));
                return;
            }
            if (errorStatus(error) === 403) {
                set({ error: 'forbidden' });
            } else {
                set({ error: 'failed_to_fetch' });
            }
        } finally {
            set({ isLoading: false });
        }
    },
    fetchPlaylists: async (params?: QueryParams) => {
        const request = ++playlistsRequest;
        set({ isLoading: true });
        try {
            const response = await api.get('/playlists', { params });
            if (request === playlistsRequest) set({ playlists: Array.isArray(response.data) ? response.data : [] });
        } catch (error) {
            console.error('Error fetching playlists:', error);
        } finally {
            if (request === playlistsRequest) set({ isLoading: false });
        }
    },
    fetchPlaylist: async (id: string) => {
        set({ isLoading: true });
        try {
            const response = await api.get(`/playlists/${id}`);
            saveOfflinePlaylist(response.data);
            set((state) => {
                const exists = state.playlists.find(p => p.id === id);
                if (exists) {
                    return { playlists: state.playlists.map(p => p.id === id ? response.data : p) };
                }
                return { playlists: [...state.playlists, response.data] };
            });
        } catch (error) {
            console.error('Error fetching playlist:', error);
            // Sem internet: usa a última cópia guardada neste aparelho
            const offline = isNetworkError(error) ? getOfflinePlaylist(id) : null;
            if (offline) {
                set((state) => ({ playlists: state.playlists.some(p => p.id === id) ? state.playlists.map(p => p.id === id ? offline : p) : [...state.playlists, offline] }));
            }
        } finally {
            set({ isLoading: false });
        }
    },
    fetchUser: async (id: string) => {
        try {
            // Check if user is already in state
            const existingUser = get().users.find(u => u.id === id);
            if (existingUser) return existingUser;

            const response = await api.get(`/users/${id}`);
            const user = response.data;

            set((state) => ({ users: [...state.users, user] }));
            return user;
        } catch (error) {
            console.error('Error fetching user:', error);
            return null;
        }
    },
    fetchUsers: async (params?: QueryParams) => {
        set({ isLoading: true });
        try {
            const response = await api.get('/users', { params });
            set({ topUsers: response.data });
        } catch (error) {
            console.error('Error fetching users:', error);
        } finally {
            set({ isLoading: false });
        }
    },

    // Cifra Actions
    addCifra: async (cifraData: Omit<Cifra, 'id' | 'createdAt' | 'updatedAt' | 'likes' | 'favorites'>) => {
        try {
            const response = await api.post('/musics', cifraData);
            set((state) => ({ cifras: [response.data, ...state.cifras] }));
            return response.data;
        } catch (error) {
            console.error('Error adding cifra:', error);
            throw error;
        }
    },
    updateCifra: async (id: string, data: Partial<Cifra>) => {
        try {
            await api.put(`/musics/${id}`, { ...data, id });
            set((state) => ({
                cifras: state.cifras.map(c => c.id === id ? { ...c, ...data } : c)
            }));
        } catch (error) {
            console.error('Error updating cifra:', error);
            throw error;
        }
    },
    deleteCifra: async (id: string) => {
        try {
            await api.delete(`/musics/${id}`);
            set((state) => ({
                cifras: state.cifras.filter(c => c.id !== id)
            }));
        } catch (error) {
            console.error('Error deleting cifra:', error);
            throw error;
        }
    },
    toggleFavoriteCifra: async (cifraId: string) => {
        try {
            const response = await api.post(`/musics/${cifraId}/favorite`);
            const { isFavorited, favoritesCount } = response.data;

            set((state) => {
                const currentUser = state.currentUser;
                if (!currentUser) return {};

                const newFavorites = isFavorited
                    ? [...currentUser.favorites, cifraId]
                    : currentUser.favorites.filter(id => id !== cifraId);

                return {
                    currentUser: { ...currentUser, favorites: newFavorites },
                    cifras: state.cifras.map(c => c.id === cifraId ? { ...c, favorites: favoritesCount } : c)
                };
            });
        } catch (error) {
            console.error('Error toggling favorite:', error);
        }
    },

    // Playlist Actions
    createPlaylist: async (playlistData: Omit<Playlist, 'id' | 'createdAt' | 'updatedAt' | 'likes'>) => {
        try {
            const response = await api.post('/playlists', playlistData);
            set((state) => ({ playlists: [response.data, ...state.playlists] }));
            return response.data;
        } catch (error) {
            console.error('Error creating playlist:', error);
            throw error;
        }
    },
    updatePlaylist: async (id: string, data: Partial<Playlist>) => {
        try {
            await api.put(`/playlists/${id}`, { ...data, id });
            set((state) => ({
                playlists: (state.playlists || []).map(p => p.id === id ? { ...p, ...data } : p)
            }));
        } catch (error) {
            console.error('Error updating playlist:', error);
            throw error;
        }
    },
    addToPlaylist: async (playlistId: string, cifraId: string) => {
        try {
            const response = await api.post(`/playlists/${playlistId}/musics/${cifraId}`);
            set((state) => ({
                playlists: state.playlists.map(p => p.id === playlistId ? response.data : p)
            }));
        } catch (error) {
            console.error('Error adding to playlist:', error);
            throw error;
        }
    },
    removeFromPlaylist: async (playlistId: string, cifraId: string) => {
        try {
            const response = await api.delete(`/playlists/${playlistId}/musics/${cifraId}`);
            set((state) => ({
                playlists: state.playlists.map(p => p.id === playlistId ? response.data : p)
            }));
        } catch (error) {
            console.error('Error removing from playlist:', error);
            throw error;
        }
    },
    reorderPlaylist: async (playlistId: string, musicIds: string[]) => {
        // Atualização otimista: reordena localmente e confirma com o servidor
        set((state) => ({
            playlists: state.playlists.map(p => p.id !== playlistId ? p : {
                ...p,
                musics: musicIds.map(id => p.musics?.find(m => m.id === id)).filter(Boolean) as Cifra[],
            })
        }));
        try {
            const response = await api.put(`/playlists/${playlistId}/order`, { musicIds });
            set((state) => ({ playlists: state.playlists.map(p => p.id === playlistId ? response.data : p) }));
        } catch (error) {
            console.error("Error reordering playlist:", error);
            await get().fetchPlaylist(playlistId);
            throw error;
        }
    },
    setTrackKey: async (playlistId: string, musicId: string, key: string | null) => {
        await api.put(`/playlists/${playlistId}/musics/${musicId}/key`, { key });
        set((state) => ({
            playlists: state.playlists.map(p => p.id !== playlistId ? p : {
                ...p,
                musics: p.musics?.map(m => m.id === musicId ? { ...m, playlistKey: key } : m),
            })
        }));
    },
    deletePlaylist: async (id: string) => {
        try {
            await api.delete(`/playlists/${id}`);
            set((state) => ({
                playlists: state.playlists.filter(p => p.id !== id)
            }));
        } catch (error) {
            console.error('Error deleting playlist:', error);
            throw error;
        }
    },
    toggleFavoritePlaylist: async (playlistId: string) => {
        try {
            const response = await api.post(`/playlists/${playlistId}/favorite`);
            const { isFavorited, favoritesCount } = response.data;

            set((state) => {
                const currentUser = state.currentUser;
                if (!currentUser) return {};

                return {
                    playlists: state.playlists.map(p => {
                        if (p.id !== playlistId) return p;

                        const currentFavoritedBy = p.favoritedBy || [];
                        const newFavoritedBy = isFavorited
                            ? [...currentFavoritedBy, currentUser]
                            : currentFavoritedBy.filter(u => u.id !== currentUser.id);

                        return {
                            ...p,
                            favorites: favoritesCount,
                            favoritedBy: newFavoritedBy
                        };
                    })
                };
            });
        } catch (error) {
            console.error('Error toggling favorite playlist:', error);
        }
    },

    // User Actions
    updateProfile: async (data: Partial<User>) => {
        try {
            const currentUser = get().currentUser;
            if (!currentUser) return;

            const response = await api.put(`/users/${currentUser.id}`, data);
            set({ currentUser: response.data });
        } catch (error) {
            console.error('Error updating profile:', error);
            throw error;
        }
    },
    deleteAccount: async () => {
        try {
            const currentUser = get().currentUser;
            if (!currentUser) return;

            await api.delete(`/users/${currentUser.id}`);
            get().logout();
        } catch (error) {
            console.error('Error deleting account:', error);
            throw error;
        }
    },
    toggleFollow: async (userId: string) => {
        try {
            const response = await api.post(`/users/${userId}/follow`);
            const { isFollowing } = response.data;

            set((state) => {
                const currentUser = state.currentUser;
                if (!currentUser) return {};

                return {
                    currentUser: {
                        ...currentUser,
                        following: isFollowing ? currentUser.following + 1 : currentUser.following - 1
                    },
                    users: state.users.map(u => u.id === userId ? {
                        ...u,
                        followers: isFollowing ? u.followers + 1 : u.followers - 1
                    } : u)
                };
            });
        } catch (error) {
            console.error('Error toggling follow:', error);
            throw error;
        }
    },

    // Auth Actions
    forgotPassword: async (email: string) => {
        set({ isLoading: true, error: null });
        try {
            await api.post('/auth/forgot-password', { email });
        } catch (error) {
            set({ error: errorText(error, 'Failed to send reset link') });
            throw error;
        } finally {
            set({ isLoading: false });
        }
    },

    resetPassword: async (email: string, token: string, newPassword: string) => {
        set({ isLoading: true, error: null });
        try {
            await api.post('/auth/reset-password', { email, token, newPassword });
        } catch (error) {
            set({ error: errorText(error, 'Failed to reset password') });
            throw error;
        } finally {
            set({ isLoading: false });
        }
    },

    confirmEmail: async (userId: string, token: string) => {
        set({ isLoading: true, error: null });
        try {
            await api.post('/auth/confirm-email', { userId, token });
        } catch (error) {
            set({ error: errorText(error, 'Failed to confirm email') });
            throw error;
        } finally {
            set({ isLoading: false });
        }
    },

    resendConfirmationEmail: async (email: string) => {
        set({ isLoading: true, error: null });
        try {
            await api.post('/auth/resend-confirmation-email', { email });
        } catch (error) {
            set({ error: errorText(error, 'Failed to resend confirmation email') });
            throw error;
        } finally {
            set({ isLoading: false });
        }
    },

    // User Connections
    fetchUserFollowing: async (userId: string) => {
        set({ isLoading: true });
        try {
            const response = await api.get(`/users/${userId}/following`);
            set((state) => ({
                userConnections: { ...state.userConnections, following: response.data }
            }));
        } catch (error) {
            console.error('Error fetching following:', error);
        } finally {
            set({ isLoading: false });
        }
    },
    fetchUserFollowers: async (userId: string) => {
        set({ isLoading: true });
        try {
            const response = await api.get(`/users/${userId}/followers`);
            set((state) => ({
                userConnections: { ...state.userConnections, followers: response.data }
            }));
        } catch (error) {
            console.error('Error fetching followers:', error);
        } finally {
            set({ isLoading: false });
        }
    },
}));

// Mantém a cópia do usuário no aparelho igual à sessão (login, perfil editado, saída).
useStore.subscribe((state, prev) => {
    if (state.currentUser !== prev.currentUser) saveCachedUser(state.currentUser);
});
