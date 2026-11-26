export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const noteIndex = (note: string) => {
    const i = NOTES.indexOf(note);
    return i !== -1 ? i : NOTES_FLAT.indexOf(note);
};

/**
 * Reconhece um acorde: C, Am, F#m7, D7M(9), A7(b13), Bm7/A, A#º, Gsus4, C/E, E7(#9) etc.
 * Usado para diferenciar linha de acordes de linha de letra e de rótulos como [Intro].
 */
const CHORD_RE = /^[A-G][#b]?(?:m(?!aj)|maj|M|dim|aug|sus|add|º|°|ø|\+|-|[0-9]|\((?:[#b+-]?[0-9]{1,2}[,/]?)+\)|[#b](?=[0-9]))*(?:\/[A-G][#b]?)?$/;

export const isChord = (token: string) => CHORD_RE.test(token);

/** Transpõe a nota do acorde (raiz e baixo, ex.: Bm7/A → Cm7/A#). */
export function transposeChord(chord: string, semitones: number): string {
    if (!semitones) return chord;
    const shift = (note: string) => {
        const i = noteIndex(note);
        if (i === -1) return note;
        return NOTES[(((i + semitones) % 12) + 12) % 12];
    };
    const [main, bass] = chord.split('/');
    const m = main.match(/^([A-G][#b]?)(.*)$/);
    if (!m) return chord;
    const out = shift(m[1]) + m[2];
    if (bass === undefined) return out;
    const b = bass.match(/^([A-G][#b]?)(.*)$/);
    return out + '/' + (b ? shift(b[1]) + b[2] : bass);
}

/** Tokens que podem aparecer numa linha de acordes além dos acordes: |, x2, (2x), -, %, [Intro] */
const isChordLineFiller = (t: string) => /^(\||\|\||-+|%|\(?\d+x\)?|\(?x\d+\)?|\[[^\]]*\])$/i.test(t);

/** Linha só com acordes (formato "acordes em cima da letra"). */
export function isChordLine(line: string): boolean {
    const tokens = line.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return false;
    let chords = 0;
    for (const t of tokens) {
        if (isChord(t)) chords++;
        else if (!isChordLineFiller(t)) return false;
    }
    return chords > 0;
}

/** Linha que é só um rótulo de seção: [Intro], [Refrão], [Primeira Parte]. */
export const isSectionLine = (line: string) => /^\s*\[[^\]]+\]\s*$/.test(line) && !isChord(line.trim().slice(1, -1));

/**
 * Transpõe uma linha de acordes mantendo o alinhamento com a letra de baixo:
 * cada acorde continua começando na mesma coluna sempre que houver espaço.
 */
export function transposeChordLine(line: string, semitones: number): string {
    if (!semitones) return line;
    let out = '';
    let last = 0;
    for (const m of line.matchAll(/\S+/g)) {
        const start = m.index!;
        const gap = line.slice(last, start);
        // Se o acorde anterior cresceu, come espaço para manter a coluna (deixa ao menos 1)
        const overflow = out.length - last;
        out += overflow > 0 ? ' '.repeat(Math.max(1, gap.length - overflow)) : gap;
        out += isChord(m[0]) ? transposeChord(m[0], semitones) : m[0];
        last = start + m[0].length;
    }
    return out + line.slice(last);
}

/**
 * Transpõe uma cifra inteira, nos dois formatos:
 * - acordes em cima da letra (linha só de acordes)
 * - acordes entre colchetes no meio da letra: "Noite [G]feliz"
 * Rótulos como [Intro] ou [Final] não são tocados.
 */
export function transposeContent(content: string, semitones: number): string {
    if (!semitones) return content;
    return content.split('\n').map(line => {
        // Linha "Tom: D" no topo da cifra acompanha a mudança de tom
        const tom = line.match(/^(\s*tom\s*:\s*)([A-G][#b]?m?)(\s*)$/i);
        if (tom) return tom[1] + transposeChord(tom[2], semitones) + tom[3];
        if (isChordLine(line)) {
            // Acordes soltos e também os entre colchetes na mesma linha
            return transposeChordLine(line, semitones).replace(/\[([^\]\s]+)\]/g, (all, c) => isChord(c) ? `[${transposeChord(c, semitones)}]` : all);
        }
        return line.replace(/\[([^\]\s]+)\]/g, (all, c) => isChord(c) ? `[${transposeChord(c, semitones)}]` : all);
    }).join('\n');
}

export function parseLines(content: string): string[] {
    return content.split('\n');
}

export function getSemitoneDifference(originalKey: string, targetKey: string): number {
    // Aceita tons menores (Am → Cm) comparando só a nota
    const root = (k: string) => k.match(/^[A-G][#b]?/)?.[0] ?? '';
    const index1 = noteIndex(root(originalKey));
    const index2 = noteIndex(root(targetKey));
    if (index1 === -1 || index2 === -1) return 0;

    let diff = index2 - index1;
    // Normaliza para -6 a +5 (caminho mais curto)
    if (diff > 6) diff -= 12;
    if (diff < -6) diff += 12;
    return diff;
}
