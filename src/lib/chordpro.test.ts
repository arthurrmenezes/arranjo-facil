import { describe, expect, it } from 'vitest';
import { fromChordPro, fromPlainText, importCifraText, inlineToAbove, isChordPro, toChordPro, toPlainText } from './chordpro';
import { capoSuggestions } from './musicUtils';

describe('acordes no meio da letra → acordes em cima', () => {
    it('alinha cada acorde na sílaba', () => {
        expect(inlineToAbove('Noite [G]feliz, noite [D]feliz')).toEqual([
            '      G            D',
            'Noite feliz, noite feliz',
        ]);
    });
    it('abre espaço na letra quando dois acordes ficam colados', () => {
        expect(inlineToAbove('[C]A[G7]mor')).toEqual(['C G7', 'A mor']);
    });
    it('linha só de acordes e linha sem acordes', () => {
        expect(inlineToAbove('[G] [D] [Em]')).toEqual(['G D Em']);
        expect(inlineToAbove('só letra')).toEqual(['só letra']);
    });
});

describe('importar ChordPro', () => {
    const cho = [
        '{title: Borboletas}',
        '{artist: Victor & Leo}',
        '{key: Bm}',
        '{capo: 2}',
        '{tempo: 76}',
        '# comentário que some',
        '{comment: Intro}',
        '[Bm] [D] [A]',
        '',
        '{start_of_chorus}',
        'Per[Bm]cebo que o [D]tempo',
        '{end_of_chorus}',
    ].join('\n');

    it('reconhece o formato', () => {
        expect(isChordPro(cho)).toBe(true);
        expect(isChordPro('[Intro]\nG D\nNoite feliz')).toBe(false);
    });
    it('lê os dados e converte a cifra', () => {
        const r = fromChordPro(cho);
        expect(r).toMatchObject({ title: 'Borboletas', artist: 'Victor & Leo', key: 'Bm', capo: 2, bpm: 76 });
        expect(r.content).toBe([
            '[Intro]',
            'Bm D A',
            '',
            '[Refrão]',
            '   Bm         D',
            'Percebo que o tempo',
        ].join('\n'));
    });
    it('mantém tablatura como está', () => {
        const r = fromChordPro('{title: x}\n{sot}\ne|--[3]--|\n{eot}');
        expect(r.content).toBe('[Tab]\ne|--[3]--|');
    });
});

describe('colar de um site de cifras', () => {
    it('aproveita tom e capotraste e tira essas linhas', () => {
        const r = fromPlainText('​Tom: E (forma dos acordes no tom de D)\nCapotraste na 2ª casa\n\n[Intro]\tD  G\nletra');
        expect(r.key).toBe('D');
        expect(r.capo).toBe(2);
        expect(r.content).toBe('[Intro]    D  G\nletra');
    });
    it('tom com sustenido e sem capo', () => {
        expect(fromPlainText('Tom: F#m\nletra').key).toBe('F#m');
    });
    it('escolhe o formato sozinho', () => {
        expect(importCifraText('{t: A}\nletra').title).toBe('A');
        expect(importCifraText('Tom: G\nletra').key).toBe('G');
    });
});

describe('exportar', () => {
    const cifra = {
        title: 'Noite Feliz', artist: 'Tradicional', originalKey: 'G', capo: 2, bpm: 90,
        content: '[Intro] G  D\n\n[Primeira Parte]\n      G            D\nNoite feliz, noite feliz\nsó letra',
    };

    it('ChordPro com os acordes dentro da letra', () => {
        expect(toChordPro(cifra)).toBe([
            '{title: Noite Feliz}', '{artist: Tradicional}', '{key: G}', '{capo: 2}', '{tempo: 90}', '',
            '{comment: Intro}', '[G] [D]', '',
            '{comment: Primeira Parte}',
            'Noite [G]feliz, noite [D]feliz',
            'só letra', '',
        ].join('\n'));
    });
    it('ChordPro exportado volta igual ao importar', () => {
        const back = fromChordPro(toChordPro(cifra));
        expect(back).toMatchObject({ title: 'Noite Feliz', artist: 'Tradicional', key: 'G', capo: 2, bpm: 90 });
        expect(back.content).toContain('      G            D\nNoite feliz, noite feliz');
    });
    it('texto comum volta igual ao importar', () => {
        const back = fromPlainText(toPlainText(cifra));
        expect(back).toMatchObject({ key: 'G', capo: 2, bpm: 90 });
        expect(back.content).toContain('[Primeira Parte]');
    });
});

describe('capotraste', () => {
    it('sugere casas com formas fáceis', () => {
        expect(capoSuggestions('Bb')).toEqual([{ capo: 1, shape: 'A' }, { capo: 3, shape: 'G' }, { capo: 6, shape: 'E' }]);
        expect(capoSuggestions('F#m')).toEqual([{ capo: 2, shape: 'Em' }, { capo: 4, shape: 'Dm' }]);
    });
});
