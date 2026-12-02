import type { User } from '../types';

/**
 * Cópia do usuário logado neste aparelho. Ao recarregar a página (F5), o site já abre logado
 * com nome e foto, em vez de mostrar "Entrar" até a API responder (o Render pode levar alguns
 * segundos para acordar). A API continua sendo quem decide: se a sessão foi recusada, a cópia some.
 * O e-mail não é guardado.
 */
const USER_KEY = 'currentUser';

export const hasSessionToken = () => {
    try { return !!localStorage.getItem('token'); } catch { return false; }
};

export function loadCachedUser(): User | null {
    try {
        if (!hasSessionToken()) return null;
        const raw = localStorage.getItem(USER_KEY);
        if (!raw) return null;
        const u = JSON.parse(raw) as Partial<User>;
        if (!u.id || !u.name) return null;
        return { email: '', favorites: [], followers: 0, following: 0, role: 'user', username: '', createdAt: '', ...u } as User;
    } catch {
        return null;
    }
}

export function saveCachedUser(user: User | null) {
    try {
        if (!user) { localStorage.removeItem(USER_KEY); return; }
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { email, ...rest } = user;
        localStorage.setItem(USER_KEY, JSON.stringify(rest));
    } catch {
        // modo privado ou armazenamento cheio: só perde a abertura rápida
    }
}

export const clearCachedUser = () => saveCachedUser(null);
