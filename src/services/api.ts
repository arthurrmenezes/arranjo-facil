import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { clearOffline } from '../lib/offline';
import { clearCachedUser } from '../lib/session';

const BASE_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:5218/api';

const api = axios.create({ baseURL: BASE_URL, timeout: 30000 });

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

/**
 * Renovação de sessão compartilhada.
 * Quando o token vence, várias telas recebem 401 ao mesmo tempo. Antes, cada uma tentava renovar
 * sozinha: a primeira trocava a chave e as outras falhavam, derrubando o login. Agora todas
 * esperam a MESMA renovação.
 */
let refreshing: Promise<string> | null = null;

export const clearSession = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    clearCachedUser();
    clearOffline(); // sessão caída: as cópias privadas não podem ficar para a próxima pessoa que usar este navegador
};

const refreshSession = (): Promise<string> => {
    if (!refreshing) {
        const refreshToken = localStorage.getItem('refreshToken');
        const accessToken = localStorage.getItem('token');
        refreshing = (refreshToken
            ? axios.post(`${BASE_URL}/auth/refresh`, { accessToken, refreshToken }, { timeout: 20000 })
                .then(r => {
                    localStorage.setItem('token', r.data.token);
                    localStorage.setItem('refreshToken', r.data.refreshToken);
                    return r.data.token as string;
                })
            : Promise.reject(new Error('sem sessão'))
        ).finally(() => { refreshing = null; });
    }
    return refreshing;
};

// Páginas que não exigem login: se a sessão expirar nelas, não precisa mandar para o login
const PUBLIC_PATHS = ['/', '/login', '/signup', '/forgot-password', '/reset-password', '/confirm-email', '/confirm-new-email', '/registration-success', '/search'];
const isPublicPage = () => {
    const p = window.location.pathname;
    return PUBLIC_PATHS.includes(p) || p.startsWith('/politicas') || p.startsWith('/cifras/') || p.startsWith('/playlists/');
};

api.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
        const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
        const isAuthCall = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/refresh');

        if (error.response?.status === 401 && original && !original._retry && !isAuthCall && localStorage.getItem('refreshToken')) {
            original._retry = true;
            try {
                const newToken = await refreshSession();
                original.headers.Authorization = `Bearer ${newToken}`;
                return api(original);
            } catch {
                clearSession();
                if (!isPublicPage()) window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    }
);

export default api;
