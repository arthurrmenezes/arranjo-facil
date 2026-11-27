import { useEffect, useRef } from 'react';
import { escapeHandler, openLayer } from './layers';

/**
 * Fecha uma janela, menu ou gaveta com a tecla Esc. Use `active` = se ela está aberta.
 * Com várias abertas ao mesmo tempo, o Esc fecha só a mais recente.
 */
export function useEscape(active: boolean, onEscape: () => void) {
    const latest = useRef(onEscape);
    useEffect(() => { latest.current = onEscape; });

    useEffect(() => {
        if (!active) return;
        const layer = openLayer();
        const onKeyDown = escapeHandler(layer, () => latest.current());
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            layer.close();
        };
    }, [active]);
}
