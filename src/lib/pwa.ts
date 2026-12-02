import { useEffect, useState, useSyncExternalStore } from 'react';

/**
 * App instalado (PWA).
 * - Android/Chrome/Edge: o navegador avisa que dá para instalar (beforeinstallprompt) e mostramos o botão "Instalar".
 * - iPhone/iPad: não existe esse aviso; a instalação é pelo Safari, em Compartilhar → Adicionar à Tela de Início.
 */

interface InstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

/** Chamado uma vez ao abrir o site (main.tsx), antes do React, para não perder o aviso do navegador. */
export function initPwa() {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault(); // o convite é nosso, no momento certo
        deferred = e as InstallPromptEvent;
        notify();
    });
    window.addEventListener('appinstalled', () => {
        deferred = null;
        installed = true;
        notify();
    });
}

export const isStandalone = () =>
    window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone e iPad (o iPad recente se apresenta como Mac, mas tem tela de toque). */
export const isIOS = () =>
    /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => (installed ? 'installed' : deferred ? 'prompt' : 'none');

/** Se dá para instalar agora e como. */
export function usePwaInstall() {
    const state = useSyncExternalStore(subscribe, snapshot, () => 'none');
    const standalone = isStandalone();
    const ios = isIOS();
    const mode: 'prompt' | 'ios' | null =
        standalone || state === 'installed' ? null : state === 'prompt' ? 'prompt' : ios ? 'ios' : null;

    const promptInstall = async () => {
        if (!deferred) return false;
        const ev = deferred;
        deferred = null;
        notify();
        await ev.prompt();
        const { outcome } = await ev.userChoice;
        return outcome === 'accepted';
    };

    return { mode, promptInstall };
}

/** Está sem internet agora? */
export function useOnline() {
    const [online, setOnline] = useState(() => navigator.onLine);
    useEffect(() => {
        const on = () => setOnline(true);
        const off = () => setOnline(false);
        window.addEventListener('online', on);
        window.addEventListener('offline', off);
        return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
    }, []);
    return online;
}
