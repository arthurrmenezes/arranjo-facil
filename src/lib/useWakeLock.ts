import { useEffect } from 'react';

/**
 * Mantém a tela acesa enquanto `active` (modo palco). O navegador solta o bloqueio quando a aba
 * fica em segundo plano, então ele é pedido de novo ao voltar. Navegadores sem suporte só ignoram.
 */
export function useWakeLock(active = true) {
    useEffect(() => {
        if (!active || !('wakeLock' in navigator)) return;
        let lock: WakeLockSentinel | null = null;
        let cancelled = false;

        const request = async () => {
            try {
                const l = await navigator.wakeLock.request('screen');
                if (cancelled) { l.release().catch(() => {}); return; }
                lock = l;
            } catch {
                // Sem permissão (bateria fraca, aba oculta): segue sem
            }
        };
        const onVisible = () => { if (document.visibilityState === 'visible') request(); };

        request();
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            cancelled = true;
            document.removeEventListener('visibilitychange', onVisible);
            lock?.release().catch(() => {});
        };
    }, [active]);
}
