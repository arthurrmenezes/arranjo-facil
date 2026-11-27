import { beforeEach, describe, expect, it } from 'vitest';
import {
    claimOfflineFor, clearOffline, getOfflineCifra, getOfflinePlaylist, hasOfflinePlaylist,
    isNetworkError, saveOfflineCifra, saveOfflinePlaylist,
} from './offline';
import { clearSession } from '../services/api';
import type { Cifra, Playlist } from '../types';

/** localStorage de mentira (os testes rodam no Node, que não tem um). */
class MemoryStorage {
    private data = new Map<string, string>();
    get length() { return this.data.size; }
    key(i: number) { return [...this.data.keys()][i] ?? null; }
    getItem(k: string) { return this.data.get(k) ?? null; }
    setItem(k: string, v: string) { this.data.set(k, String(v)); }
    removeItem(k: string) { this.data.delete(k); }
    clear() { this.data.clear(); }
}

const playlist = (id: string) => ({ id, title: 'Privada ' + id, musics: [] }) as unknown as Playlist;
const cifra = (id: string) => ({ id, title: 'Cifra ' + id, content: 'C\nx' }) as unknown as Cifra;
const offlineKeys = () => Object.keys(Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => [localStorage.key(i), 1]))).filter(k => k.startsWith('af:offline'));

beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true });
});

describe('cópia offline', () => {
    it('guarda e devolve playlists e cifras', () => {
        saveOfflinePlaylist(playlist('p1'));
        saveOfflineCifra(cifra('c1'));
        expect(getOfflinePlaylist('p1')?.title).toBe('Privada p1');
        expect(getOfflineCifra('c1')?.title).toBe('Cifra c1');
        expect(hasOfflinePlaylist('p1')).toBe(true);
        expect(hasOfflinePlaylist('nao-existe')).toBe(false);
    });

    it('guarda só as 30 mais recentes', () => {
        for (let i = 0; i < 40; i++) saveOfflinePlaylist(playlist('p' + i));
        const keys = offlineKeys();
        expect(keys.length).toBeLessThanOrEqual(30);
        expect(getOfflinePlaylist('p39')).not.toBeNull();
    });

    it('clearOffline apaga as cópias e o dono, mas não mexe no resto do navegador', () => {
        saveOfflinePlaylist(playlist('p1'));
        claimOfflineFor('ana');
        localStorage.setItem('tema', 'escuro');
        clearOffline();
        expect(offlineKeys()).toEqual([]);
        expect(localStorage.getItem('af:offline-owner')).toBeNull();
        expect(localStorage.getItem('tema')).toBe('escuro');
    });

    it('reconhece erro de rede (sem resposta do servidor)', () => {
        expect(isNetworkError(new Error('Network Error'))).toBe(true);
        expect(isNetworkError({ response: { status: 500 } })).toBe(false);
    });
});

describe('cópias offline pertencem a quem estava logado (S23)', () => {
    it('a mesma conta mantém as cópias ao entrar de novo', () => {
        claimOfflineFor('ana');
        saveOfflinePlaylist(playlist('p1'));
        claimOfflineFor('ana');
        expect(getOfflinePlaylist('p1')).not.toBeNull();
    });

    it('outra conta no mesmo navegador não herda as cópias da anterior', () => {
        claimOfflineFor('ana');
        saveOfflinePlaylist(playlist('privada-da-ana'));
        claimOfflineFor('bia');
        expect(getOfflinePlaylist('privada-da-ana')).toBeNull();
        expect(localStorage.getItem('af:offline-owner')).toBe('bia');
    });

    it('cópias de dono desconhecido (de versões antigas) são apagadas na primeira entrada', () => {
        saveOfflinePlaylist(playlist('antiga'));
        claimOfflineFor('ana');
        expect(getOfflinePlaylist('antiga')).toBeNull();
    });

    it('quando a sessão cai sem o botão Sair, as cópias privadas somem junto com os tokens', () => {
        claimOfflineFor('ana');
        saveOfflinePlaylist(playlist('privada'));
        saveOfflineCifra(cifra('privada'));
        localStorage.setItem('token', 'jwt');
        localStorage.setItem('refreshToken', 'refresh');

        clearSession(); // o que o site faz quando a renovação da sessão é recusada

        expect(localStorage.getItem('token')).toBeNull();
        expect(localStorage.getItem('refreshToken')).toBeNull();
        expect(getOfflinePlaylist('privada')).toBeNull();
        expect(getOfflineCifra('privada')).toBeNull();
    });
});
