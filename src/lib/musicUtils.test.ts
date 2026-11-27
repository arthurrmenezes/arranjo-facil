import { describe, expect, it } from 'vitest';
import {
    getSemitoneDifference, isChord, isChordLine, isSectionLine,
    transposeChord, transposeChordLine, transposeContent,
} from './musicUtils';

describe('isChord', () => {
    it.each(['C', 'Am', 'F#m7', 'D7M(9)', 'Bm7/A', 'Gsus4', 'C/E', 'A#º', 'Bb', 'E7(#9)'])('reconhece %s', c => {
        expect(isChord(c)).toBe(true);
    });
    it.each(['Noite', 'feliz', 'Intro', 'H', 'Do', 'letra,'])('não confunde "%s" com acorde', t => {
        expect(isChord(t)).toBe(false);
    });
});

describe('transposeChord', () => {
    it('sobe e desce em semitons, dando a volta na escala', () => {
        expect(transposeChord('C', 2)).toBe('D');
        expect(transposeChord('B', 1)).toBe('C');
        expect(transposeChord('C', -1)).toBe('B');
        expect(transposeChord('A', 12)).toBe('A');
    });
    it('mantém o sufixo e transpõe o baixo', () => {
        expect(transposeChord('Bm7/A', 1)).toBe('Cm7/A#');
        expect(transposeChord('F#m', 2)).toBe('G#m');
    });
    it('entende bemóis na entrada', () => {
        expect(transposeChord('Bb', 2)).toBe('C');
        expect(transposeChord('Eb', 0)).toBe('Eb');
    });
});

describe('getSemitoneDifference', () => {
    it('pega o caminho mais curto', () => {
        expect(getSemitoneDifference('C', 'D')).toBe(2);
        expect(getSemitoneDifference('C', 'B')).toBe(-1);
        expect(getSemitoneDifference('G', 'C')).toBe(5);
        expect(getSemitoneDifference('C', 'F#')).toBe(6);
    });
    it('aceita tons menores e bemóis, e ignora tom inválido', () => {
        expect(getSemitoneDifference('Am', 'Cm')).toBe(3);
        expect(getSemitoneDifference('Bb', 'C')).toBe(2);
        expect(getSemitoneDifference('?', 'C')).toBe(0);
    });
});

describe('linhas', () => {
    it('diferencia linha de acordes, de letra e rótulo de seção', () => {
        expect(isChordLine('G        D')).toBe(true);
        expect(isChordLine('| Am | F | C |')).toBe(true);
        expect(isChordLine('Noite feliz, noite feliz')).toBe(false);
        expect(isSectionLine('[Intro]')).toBe(true);
        expect(isSectionLine('[G]')).toBe(false);
    });
    it('mantém o alinhamento dos acordes com a letra', () => {
        expect(transposeChordLine('G        D', 2)).toBe('A        E');
        // acorde que cresce come o espaço seguinte, sem grudar no próximo
        expect(transposeChordLine('C  G', 1)).toBe('C# G#');
    });
});

describe('transposeContent', () => {
    it('transpõe acordes em cima da letra sem mexer na letra', () => {
        expect(transposeContent('G        D\nNoite feliz', 2)).toBe('A        E\nNoite feliz');
    });
    it('transpõe acordes entre colchetes e preserva rótulos de seção', () => {
        expect(transposeContent('[Intro]\nNoite [G]feliz, [D]noite', 2)).toBe('[Intro]\nNoite [A]feliz, [E]noite');
    });
    it('acompanha a linha "Tom:"', () => {
        expect(transposeContent('Tom: D\nD  A', 2)).toBe('Tom: E\nE  B');
    });
    it('sem mudança de tom devolve o texto igual', () => {
        const t = 'Tom: D\n[Intro]\nD  A\nletra';
        expect(transposeContent(t, 0)).toBe(t);
    });
    it('ida e volta devolve os mesmos acordes (o espaçamento pode mudar quando o acorde cresce)', () => {
        const t = ['[Refrão]', 'C       G', 'Letra [Am]aqui', 'F     C/E     Dm7'].join('\n');
        const norm = (x: string) => x.replace(/ +/g, ' ');
        expect(norm(transposeContent(transposeContent(t, 5), -5))).toBe(norm(t));
    });
});
