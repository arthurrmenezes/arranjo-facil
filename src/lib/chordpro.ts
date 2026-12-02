import { chordParts, cleanCifraContent, isChord, isChordLine, isColonLabel, isSectionLine, transposeToken } from './musicUtils';

/** Acorde (também com parêntese ou caminho do baixo) vai entre colchetes; o resto (|, x2) fica como está. */
const asChordPro = (t: string) => (chordParts(t) || transposeToken(t, 1) !== t ? `[${t}]` : t);

/** O que dá para tirar de um texto importado ou colado, além da cifra em si. */
export interface ImportedCifra {
    title?: string;
    artist?: string;
    /** Tom dos acordes como estão escritos */
    key?: string;
    capo?: number;
    bpm?: number;
    content: string;
}

export interface ExportableCifra {
    title: string;
    artist: string;
    originalKey: string;
    capo?: number;
    bpm?: number | null;
    content: string;
}

const DIRECTIVE = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i;

/** Texto em ChordPro: tem diretivas como {title: ...} ou {start_of_chorus}. */
export function isChordPro(text: string): boolean {
    const directives = text.split('\n').filter(l => DIRECTIVE.test(l)).map(l => l.match(DIRECTIVE)![1].toLowerCase());
    return directives.some(d => /^(t|title|st|subtitle|artist|key|soc|start_of_\w+|c|comment|ci|cb|capo|tempo)$/.test(d));
}

/** Nome do tom como o app usa (primeira letra maiúscula, "m" para menor). Vazio se não for um tom. */
function normalizeKey(raw?: string): string | undefined {
    const m = raw?.trim().match(/^([A-Ga-g])([#b]?)(m(?!aj))?/);
    if (!m) return undefined;
    return m[1].toUpperCase() + m[2] + (m[3] ? 'm' : '');
}

const toInt = (raw: string | undefined, min: number, max: number) => {
    const n = parseInt(raw ?? '', 10);
    return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};

/**
 * Converte uma linha com acordes no meio ("Noite [G]feliz") para o formato de duas linhas,
 * acordes em cima da letra, que é como as cifras ficam no app.
 */
export function inlineToAbove(line: string): string[] {
    const parts = line.split(/(\[[^\]]+\])/);
    if (!parts.some(p => p.startsWith('[') && isChord(p.slice(1, -1)))) return [line];

    let chords = '';
    let lyric = '';
    for (const part of parts) {
        const chord = part.startsWith('[') && part.endsWith(']') ? part.slice(1, -1) : null;
        if (chord !== null && isChord(chord)) {
            // Acorde começa na coluna da sílaba; se o anterior ainda ocupa o lugar, a letra abre espaço
            const col = Math.max(lyric.length, chords.length ? chords.length + 1 : 0);
            lyric = lyric.padEnd(col);
            chords = chords.padEnd(col) + chord;
        } else {
            lyric += part;
        }
    }
    return lyric.trim() ? [chords, lyric.trimEnd()] : [chords];
}

const SHORT_SECTIONS: Record<string, string> = { soc: 'chorus', sov: 'verse', sob: 'bridge', sot: 'tab', sog: 'grid' };

const SECTION_NAMES: Record<string, string> = {
    chorus: 'Refrão',
    verse: 'Parte',
    bridge: 'Ponte',
    tab: 'Tab',
    grid: '',
};

/** Lê ChordPro e devolve a cifra no formato do app, mais título, artista, tom, capo e andamento. */
export function fromChordPro(text: string): ImportedCifra {
    const out: ImportedCifra = { content: '' };
    const lines: string[] = [];
    let inTab = false;

    for (const raw of cleanCifraContent(text).replace(/\t/g, '    ').split('\n')) {
        const d = raw.match(DIRECTIVE);
        if (d) {
            const name = d[1].toLowerCase();
            const value = (d[2] ?? '').trim();
            switch (name) {
                case 't': case 'title': out.title = value; break;
                case 'st': case 'subtitle': case 'artist': out.artist ??= value; break;
                case 'key': out.key = normalizeKey(value); break;
                case 'capo': out.capo = toInt(value, 0, 11); break;
                case 'tempo': out.bpm = toInt(value, 30, 300); break;
                case 'c': case 'comment': case 'ci': case 'comment_italic': case 'cb': case 'comment_box':
                    if (value) lines.push(`[${value}]`);
                    break;
                case 'soc': case 'sov': case 'sob': case 'sot': case 'sog': {
                    const kind = SHORT_SECTIONS[name];
                    const label = value || SECTION_NAMES[kind];
                    if (label) lines.push(`[${label}]`);
                    inTab = kind === 'tab';
                    break;
                }
                default: {
                    const start = name.match(/^start_of_(\w+)$/);
                    if (start) {
                        const label = value || SECTION_NAMES[start[1]] || '';
                        if (label) lines.push(`[${label}]`);
                        inTab = start[1] === 'tab';
                    } else if (/^(eot|end_of_tab)$/.test(name)) {
                        inTab = false;
                    }
                    // Demais diretivas (end_of_*, fontes, cores...) não mudam o texto
                }
            }
            continue;
        }
        if (/^\s*#/.test(raw)) continue; // comentário do ChordPro
        lines.push(...(inTab ? [raw] : inlineToAbove(raw)));
    }

    out.content = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return out;
}

/**
 * Texto colado de um site de cifras: tira caracteres invisíveis, troca tabulação por espaços e
 * aproveita as linhas "Tom: G", "Capotraste na 2ª casa" e "forma dos acordes no tom de D".
 */
export function fromPlainText(text: string): ImportedCifra {
    const out: ImportedCifra = { content: '' };
    let soundKey: string | undefined;
    let shapeKey: string | undefined;
    const kept: string[] = [];

    for (const line of cleanCifraContent(text).replace(/\t/g, '    ').split('\n')) {
        const tom = line.match(/^\s*tom\s*:\s*([A-G][#b]?m?)(?=\s|$|\()(.*)$/i);
        if (tom && !soundKey) {
            soundKey = normalizeKey(tom[1]);
            const shape = tom[2].match(/forma\D*tom de\s+([A-G][#b]?m?)/i);
            if (shape) shapeKey = normalizeKey(shape[1]);
            continue;
        }
        const shape = line.match(/^\s*\(?\s*forma dos acordes no tom de\s+([A-G][#b]?m?)\s*\)?\s*$/i);
        if (shape) { shapeKey = normalizeKey(shape[1]); continue; }
        const capo = line.match(/^\s*(?:capotraste|capo)\s*(?:na|no|:)?\s*(\d{1,2})\s*(?:ª|º|a|o)?\s*(?:casa|traste)?\s*$/i);
        if (capo && out.capo === undefined) { out.capo = toInt(capo[1], 0, 11); continue; }
        const bpm = line.match(/^\s*(?:bpm|andamento|tempo)\s*:?\s*(\d{2,3})\s*(?:bpm)?\s*$/i);
        if (bpm && out.bpm === undefined) { out.bpm = toInt(bpm[1], 30, 300); continue; }
        kept.push(line.trimEnd());
    }

    // Com capo, o tom que importa para o app é o dos acordes escritos (a "forma")
    out.key = shapeKey ?? soundKey;
    out.content = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return out;
}

/** Importa um arquivo ou texto colado: ChordPro se parecer ChordPro, senão texto comum. */
export const importCifraText = (text: string): ImportedCifra =>
    isChordPro(text) ? fromChordPro(text) : fromPlainText(text);

/** Junta uma linha de acordes com a letra de baixo em uma linha só, com os acordes entre colchetes. */
function mergeChordsIntoLyric(chordLine: string, lyric: string): string {
    let out = lyric;
    const chords = [...chordLine.matchAll(/\S+/g)];
    // De trás para frente, para as posições da frente não mudarem
    for (let i = chords.length - 1; i >= 0; i--) {
        const { 0: token, index } = chords[i];
        const text = asChordPro(token);
        out = out.padEnd(index!);
        out = out.slice(0, index) + text + out.slice(index);
    }
    return out.trimEnd();
}

/** Uma linha de acordes sozinha (intro, solo): "[Intro] Bm D" vira o rótulo e os acordes entre colchetes. */
function chordLineToChordPro(line: string): string[] {
    const out: string[] = [];
    const tokens = line.trim().split(/\s+/);
    const label = tokens.filter(t => (/^\[[^\]]+\]$/.test(t) && !isChord(t.slice(1, -1))) || isColonLabel(t));
    for (const l of label) out.push(`{comment: ${l.replace(/^\[|\]$|:$/g, '')}}`);
    const rest = tokens.filter(t => !label.includes(t)).map(asChordPro);
    if (rest.length) out.push(rest.join(' '));
    return out;
}

/** Exporta no formato ChordPro (.cho), aberto por OnSong, SongBook, WorshipTools e outros. */
export function toChordPro(cifra: ExportableCifra): string {
    const head = [`{title: ${cifra.title}}`, `{artist: ${cifra.artist}}`, `{key: ${cifra.originalKey}}`];
    if (cifra.capo) head.push(`{capo: ${cifra.capo}}`);
    if (cifra.bpm) head.push(`{tempo: ${cifra.bpm}}`);

    const lines = cleanCifraContent(cifra.content).split('\n');
    const body: string[] = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (isSectionLine(line)) {
            body.push(`{comment: ${line.trim().slice(1, -1)}}`);
        } else if (isChordLine(line)) {
            const next = lines[i + 1];
            const nextIsLyric = next !== undefined && next.trim() !== '' && !isChordLine(next) && !isSectionLine(next);
            if (nextIsLyric && !/\[[^\]]+\]/.test(line)) {
                body.push(mergeChordsIntoLyric(line, next));
                i++;
            } else {
                body.push(...chordLineToChordPro(line));
            }
        } else {
            body.push(line.trimEnd());
        }
    }
    return [...head, '', ...body].join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Exporta como texto comum, com título, artista, tom e capo no topo (importa de volta do mesmo jeito). */
export function toPlainText(cifra: ExportableCifra): string {
    const head = [`${cifra.title} - ${cifra.artist}`, `Tom: ${cifra.originalKey}`];
    if (cifra.capo) head.push(`Capotraste na ${cifra.capo}ª casa`);
    if (cifra.bpm) head.push(`BPM: ${cifra.bpm}`);
    return [...head, '', cleanCifraContent(cifra.content).trim(), ''].join('\n');
}

/** Nome de arquivo seguro: "Borboletas - Victor & Leo.cho" */
export const exportFileName = (cifra: ExportableCifra, ext: string) =>
    `${cifra.title} - ${cifra.artist}`.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) + '.' + ext;

/** Baixa um texto como arquivo. */
export function downloadText(fileName: string, text: string, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
