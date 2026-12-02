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
const CHORD_RE = /^[A-G][#b]?(?:m(?!aj)|maj|M|dim|aug|sus|add|º|°|ø|\+|-|[0-9]|\((?:(?:add|sus|maj|M)?[#b+-]?[0-9]{1,2}[+-]?[,/]?)+\)|[#b](?=[0-9])|\/[0-9]{1,2}(?![0-9]))*(?:\/[A-G][#b]?)?$/;

export const isChord = (token: string) => CHORD_RE.test(token);

const rootOf = (k: string) => k.match(/^[A-G][#b]?/)?.[0] ?? '';

/** Tom menor: Am, F#m, Bbm... */
export const isMinorKey = (key: string) => /^[A-G][#b]?m(?!aj)/.test(key);

/**
 * Tons que se escrevem com bemol (F, Bb, Eb, Ab, Db e os menores Dm, Gm, Cm, Fm, Bbm, Ebm).
 * Os demais usam sustenido. Índices: 0=C, 1=C#/Db, 2=D ... 11=B.
 */
const FLAT_MAJOR = new Set([1, 3, 5, 8, 10]);
const FLAT_MINOR = new Set([0, 2, 3, 5, 7, 10]);

/** O tom de destino pede bemol? (ex.: transpor de C para F pede Bb, não A#) */
export function flatsFor(originalKey: string, semitones: number): boolean {
    const i = noteIndex(rootOf(originalKey));
    if (i === -1) return false;
    const target = (((i + semitones) % 12) + 12) % 12;
    return (isMinorKey(originalKey) ? FLAT_MINOR : FLAT_MAJOR).has(target);
}

/** Nome do tom depois de transpor, com bemol ou sustenido conforme o tom de destino (Am +3 → Cm). */
export function transposeKey(key: string, semitones: number): string {
    return transposeChord(key, semitones, flatsFor(key, semitones));
}

/** Tons maiores e menores com formas fáceis no violão (sem pestana). */
const EASY_SHAPES = new Set(['C', 'D', 'E', 'G', 'A', 'Am', 'Dm', 'Em']);

/**
 * Onde pôr o capotraste para tocar um tom com formas fáceis. Ex.: para Bb → capo 1 (forma de A) ou 3 (forma de G).
 * Devolve as casas de 1 a 7 cuja forma é fácil; a forma vem com a grafia do tom (sustenido ou bemol).
 */
export function capoSuggestions(soundingKey: string): { capo: number; shape: string }[] {
    const out: { capo: number; shape: string }[] = [];
    for (let capo = 1; capo <= 7; capo++) {
        const shape = transposeKey(soundingKey, -capo);
        if (EASY_SHAPES.has(shape)) out.push({ capo, shape });
    }
    return out;
}

/** Transpõe a nota do acorde (raiz e baixo, ex.: Bm7/A → Cm7/A#). Com flats, escreve bemol em vez de sustenido. */
export function transposeChord(chord: string, semitones: number, flats = false): string {
    if (!semitones) return chord;
    const scale = flats ? NOTES_FLAT : NOTES;
    const shift = (note: string) => {
        const i = noteIndex(note);
        if (i === -1) return note;
        return scale[(((i + semitones) % 12) + 12) % 12];
    };
    // O baixo é a barra seguida de nota ("Bm7/A"); "E6/9" não tem baixo, a barra faz parte do acorde
    const slash = chord.search(/\/[A-G]/);
    const main = slash < 0 ? chord : chord.slice(0, slash);
    const bass = slash < 0 ? undefined : chord.slice(slash + 1);
    const m = main.match(/^([A-G][#b]?)(.*)$/);
    if (!m) return chord;
    const out = shift(m[1]) + m[2];
    if (bass === undefined) return out;
    const b = bass.match(/^([A-G][#b]?)(.*)$/);
    return out + '/' + (b ? shift(b[1]) + b[2] : bass);
}

/** Rótulo com dois-pontos no começo de uma linha de acordes: "Intro: G D", "Solo: Am F". */
export const isColonLabel = (t: string) =>
    /^(intro|introdução|introducao|solo|final|riff|refrão|refrao|ponte|interlúdio|interludio|base|dedilhado|passagem|pré-refrão|pre-refrao|coda|outro|verso|ref):$/i.test(t);

/** Caminho do baixo entre parênteses: "(D-D-C#-C)". */
const BASS_WALK = /^\(([A-G][#b]?(?:-[A-G][#b]?)+)\)$/;

/**
 * Acorde com parêntese grudado de um lado: "(B", "C)" em "( B C )" ou "(Am  G)".
 * Devolve [antes, acorde, depois] ou null se não houver acorde.
 */
export function chordParts(t: string): [string, string, string] | null {
    for (const pre of t.startsWith('(') ? ['', '('] : ['']) {
        for (const post of t.endsWith(')') ? ['', ')'] : ['']) {
            const core = t.slice(pre.length, t.length - post.length);
            if (core && isChord(core)) return [pre, core, post];
        }
    }
    return null;
}

const isChordToken = (t: string) => chordParts(t) !== null || BASS_WALK.test(t);

/** Transpõe um pedaço de linha de acordes (acorde, acorde com parêntese, caminho do baixo); o resto fica igual. */
export function transposeToken(t: string, semitones: number, flats = false): string {
    const walk = t.match(BASS_WALK);
    if (walk) return '(' + walk[1].split('-').map(n => transposeChord(n, semitones, flats)).join('-') + ')';
    const p = chordParts(t);
    return p ? p[0] + transposeChord(p[1], semitones, flats) + p[2] : t;
}

/** Tokens que podem aparecer numa linha de acordes além dos acordes: |, x2, (2x), -, %, ( ), [Intro], Intro: */
const isChordLineFiller = (t: string) => /^(\||\|\||-+|%|\(|\)|\(?\d+x\)?|\(?x\d+\)?|\[[^\]]*\])$/i.test(t) || isColonLabel(t);

/** Linha só com acordes (formato "acordes em cima da letra"). */
export function isChordLine(line: string): boolean {
    const tokens = line.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return false;
    let chords = 0;
    for (const t of tokens) {
        if (isChordToken(t)) chords++;
        else if (!isChordLineFiller(t)) return false;
    }
    return chords > 0;
}

/**
 * Tira caracteres invisíveis que vêm junto quando a cifra é copiada de outros sites
 * (espaço de largura zero, BOM, \r) e troca o espaço "não separável" por espaço comum.
 * Sem isso "\u200B[Refrão]" não vira rótulo e "\u200B   Bm   D" não é reconhecida como linha de acordes.
 */
export const cleanCifraContent = (content: string) =>
    content.replace(/[\u200B-\u200D\u2060\uFEFF\r]/g, '').replace(/\u00A0/g, ' ');

/** Linha que é só um rótulo de seção: [Intro], [Refrão], [Primeira Parte]. */
export const isSectionLine = (line: string) => /^\s*\[[^\]]+\]\s*$/.test(line) && !isChord(line.trim().slice(1, -1));

/**
 * Transpõe uma linha de acordes mantendo o alinhamento com a letra de baixo:
 * cada acorde continua começando na mesma coluna sempre que houver espaço.
 */
export function transposeChordLine(line: string, semitones: number, flats = false): string {
    if (!semitones) return line;
    let out = '';
    let last = 0;
    for (const m of line.matchAll(/\S+/g)) {
        const start = m.index!;
        const gap = line.slice(last, start);
        // Se o acorde anterior cresceu, come espaço para manter a coluna (deixa ao menos 1)
        const overflow = out.length - last;
        out += overflow > 0 ? ' '.repeat(Math.max(1, gap.length - overflow)) : gap;
        out += transposeToken(m[0], semitones, flats);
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
export function transposeContent(content: string, semitones: number, flats = false): string {
    content = cleanCifraContent(content);
    if (!semitones) return content;
    return content.split('\n').map(line => {
        // Linha "Tom: D" no topo da cifra acompanha a mudança de tom
        const tom = line.match(/^(\s*tom\s*:\s*)([A-G][#b]?m?)(\s*)$/i);
        if (tom) return tom[1] + transposeChord(tom[2], semitones, flats) + tom[3];
        if (isChordLine(line)) {
            // Acordes soltos e também os entre colchetes na mesma linha
            return transposeChordLine(line, semitones, flats).replace(/\[([^\]\s]+)\]/g, (all, c) => isChord(c) ? `[${transposeChord(c, semitones, flats)}]` : all);
        }
        return line.replace(/\[([^\]\s]+)\]/g, (all, c) => isChord(c) ? `[${transposeChord(c, semitones, flats)}]` : all);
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
