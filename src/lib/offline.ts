import type { Cifra, Playlist } from '../types';

/**
 * Cópia local de playlists e cifras para tocar sem internet.
 * Toda vez que uma playlist ou cifra é aberta com sucesso, a cópia é guardada aqui.
 * Quando a rede falha, a tela usa a última cópia. Guardamos só as mais recentes para não
 * encher o armazenamento do aparelho, e tudo é apagado ao sair da conta.
 */
const PREFIX = 'af:offline:';
const MAX_ITEMS = 30;

type Kind = 'playlist' | 'cifra';

const read = <T,>(kind: Kind, id: string): T | null => {
    try {
        const raw = localStorage.getItem(`${PREFIX}${kind}:${id}`);
        return raw ? (JSON.parse(raw).data as T) : null;
    } catch {
        return null;
    }
};

const write = (kind: Kind, id: string, data: unknown) => {
    const save = () => localStorage.setItem(`${PREFIX}${kind}:${id}`, JSON.stringify({ at: Date.now(), data }));
    try {
        save();
    } catch {
        // Armazenamento cheio: libera as cópias mais antigas e tenta uma vez
        prune(Math.floor(MAX_ITEMS / 2));
        try { save(); } catch { /* sem espaço; segue sem cópia offline */ }
        return;
    }
    prune(MAX_ITEMS);
};

/** Mantém só as `keep` cópias mais recentes. */
const prune = (keep: number) => {
    try {
        const entries: { key: string; at: number }[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key?.startsWith(PREFIX)) continue;
            let at = 0;
            try { at = JSON.parse(localStorage.getItem(key) ?? '{}').at ?? 0; } catch { /* entrada corrompida: vira a mais antiga */ }
            entries.push({ key, at });
        }
        entries.sort((a, b) => b.at - a.at).slice(keep).forEach(e => localStorage.removeItem(e.key));
    } catch { /* ignora */ }
};

export const saveOfflinePlaylist = (p: Playlist) => write('playlist', p.id, p);
export const getOfflinePlaylist = (id: string) => read<Playlist>('playlist', id);
export const saveOfflineCifra = (c: Cifra) => write('cifra', c.id, c);
export const getOfflineCifra = (id: string) => read<Cifra>('cifra', id);
export const hasOfflinePlaylist = (id: string) => getOfflinePlaylist(id) !== null;

/** Apaga todas as cópias (usado ao sair da conta, para não deixar dados no aparelho). */
export const clearOffline = () => {
    try {
        const keys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key?.startsWith(PREFIX)) keys.push(key);
        }
        keys.forEach(k => localStorage.removeItem(k));
    } catch { /* ignora */ }
    // Também limpa o cache de dados do service worker
    try { navigator.serviceWorker?.controller?.postMessage({ type: 'clear-data' }); } catch { /* ignora */ }
};

export const isNetworkError = (error: unknown): boolean =>
    !!error && typeof error === 'object' && !('response' in error && (error as { response?: unknown }).response);
