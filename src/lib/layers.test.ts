import { describe, expect, it, vi } from 'vitest';
import { escapeHandler, openLayer, openLayerCount } from './layers';

const key = (k: string, extra: Partial<{ defaultPrevented: boolean; isComposing: boolean }> = {}) => ({
    key: k, defaultPrevented: false, isComposing: false, preventDefault: vi.fn(), ...extra,
});

describe('camadas abertas', () => {
    it('com uma só, ela é a de cima; ao fechar não sobra nada', () => {
        const base = openLayerCount();
        const a = openLayer();
        expect(a.isTop()).toBe(true);
        a.close();
        expect(openLayerCount()).toBe(base);
    });

    it('a mais recente é a de cima e, ao fechá-la, a anterior volta a ser', () => {
        const a = openLayer();
        const b = openLayer();
        expect(a.isTop()).toBe(false);
        expect(b.isTop()).toBe(true);
        b.close();
        expect(a.isTop()).toBe(true);
        a.close();
    });

    it('fechar a de baixo primeiro não tira quem está em cima', () => {
        const a = openLayer();
        const b = openLayer();
        a.close();
        expect(b.isTop()).toBe(true);
        b.close();
    });

    it('fechar duas vezes não atrapalha as outras', () => {
        const base = openLayerCount();
        const a = openLayer();
        const b = openLayer();
        b.close();
        b.close();
        expect(a.isTop()).toBe(true);
        a.close();
        expect(openLayerCount()).toBe(base);
    });
});

describe('Esc fecha só a camada de cima', () => {
    it('Esc chama o fechamento e consome o evento', () => {
        const layer = openLayer();
        const close = vi.fn();
        const e = key('Escape');
        escapeHandler(layer, close)(e);
        expect(close).toHaveBeenCalledTimes(1);
        expect(e.preventDefault).toHaveBeenCalled();
        layer.close();
    });

    it('outras teclas não fecham nada', () => {
        const layer = openLayer();
        const close = vi.fn();
        for (const k of ['Enter', ' ', 'Tab', 'ArrowDown', 'Esc', 'a']) escapeHandler(layer, close)(key(k));
        expect(close).not.toHaveBeenCalled();
        layer.close();
    });

    it('com duas janelas abertas, o primeiro Esc fecha a de cima e o segundo, a de baixo', () => {
        const baixo = openLayer();
        const cima = openLayer();
        const fechaBaixo = vi.fn(() => baixo.close());
        const fechaCima = vi.fn(() => cima.close());
        const noBaixo = escapeHandler(baixo, fechaBaixo);
        const noCima = escapeHandler(cima, fechaCima);

        // o Esc chega aos dois tratadores (ambos escutam o documento)
        noBaixo(key('Escape')); noCima(key('Escape'));
        expect(fechaCima).toHaveBeenCalledTimes(1);
        expect(fechaBaixo).not.toHaveBeenCalled();

        noBaixo(key('Escape')); noCima(key('Escape'));
        expect(fechaBaixo).toHaveBeenCalledTimes(1);
        expect(fechaCima).toHaveBeenCalledTimes(1); // já estava fechada
    });

    it('ignora o Esc que alguém já tratou e o Esc durante a composição de texto', () => {
        const layer = openLayer();
        const close = vi.fn();
        escapeHandler(layer, close)(key('Escape', { defaultPrevented: true }));
        escapeHandler(layer, close)(key('Escape', { isComposing: true }));
        expect(close).not.toHaveBeenCalled();
        layer.close();
    });
});
