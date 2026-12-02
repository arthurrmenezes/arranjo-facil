import { describe, expect, it } from 'vitest';
import {
    cleanCifraContent, flatsFor, getSemitoneDifference, isChord, isChordLine, isMinorKey, isSectionLine,
    transposeChord, transposeChordLine, transposeContent, transposeKey,
} from './musicUtils';
import { keysFor } from './constants';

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

describe('bemol ou sustenido conforme o tom de destino', () => {
    it('tons com bemol escrevem bemol (C → F: Bb, não A#)', () => {
        expect(flatsFor('C', 5)).toBe(true);
        expect(transposeContent('C   Bb\nletra', 5, flatsFor('C', 5))).toBe('F   Eb\nletra');
        expect(transposeContent('G   D', 3, flatsFor('G', 3))).toBe('Bb  F');
    });
    it('tons com sustenido continuam em sustenido (C → D: F#)', () => {
        expect(flatsFor('C', 2)).toBe(false);
        expect(transposeChord('E', 2, flatsFor('C', 2))).toBe('F#');
    });
    it('tons menores seguem a própria regra (Am +3 → Cm; Am +5 → Dm; Am +1 → Bbm)', () => {
        expect(transposeKey('Am', 3)).toBe('Cm');
        expect(transposeKey('Am', 5)).toBe('Dm');
        expect(transposeKey('Am', 1)).toBe('Bbm');
        expect(transposeKey('Em', 2)).toBe('F#m');
    });
    it('nome do tom maior acompanha o destino', () => {
        expect(transposeKey('C', 1)).toBe('Db');
        expect(transposeKey('C', 6)).toBe('F#');
        expect(transposeKey('G', 3)).toBe('Bb');
        expect(transposeKey('C', 0)).toBe('C');
    });
    it('reconhece tom menor', () => {
        expect(isMinorKey('Am')).toBe(true);
        expect(isMinorKey('F#m')).toBe(true);
        expect(isMinorKey('C')).toBe(false);
        expect(isMinorKey('Cmaj')).toBe(false);
    });
    it('keysFor devolve os tons do mesmo modo da música', () => {
        expect(keysFor('Am')).toContain('Gm');
        expect(keysFor('Am')).not.toContain('G');
        expect(keysFor('C')).toContain('Bb');
    });
});

describe('cifra copiada de outro site', () => {
    // Caso real ("Borboletas"): as linhas vinham com um espaço de largura zero no começo
    const copied = '\u200B[Intro] Bm  D\n\u200B[Primeira Parte]\n\u200B    Bm      D\r\n\u200BPercebo que o tempo';
    it('tira os caracteres invisíveis', () => {
        expect(cleanCifraContent(copied)).toBe('[Intro] Bm  D\n[Primeira Parte]\n    Bm      D\nPercebo que o tempo');
        expect(cleanCifraContent('G\u00A0\u00A0D')).toBe('G  D');
    });
    it('reconhece rótulos e acordes depois de limpar', () => {
        const lines = transposeContent(copied, 0).split('\n');
        expect(isChordLine(lines[0])).toBe(true);
        expect(isSectionLine(lines[1])).toBe(true);
        expect(isChordLine(lines[2])).toBe(true);
        expect(transposeContent(copied, 2).split('\n')[2]).toBe('    C#m     E');
    });
});
