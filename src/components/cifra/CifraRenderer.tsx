import { useMemo } from 'react';
import { cn } from '../../lib/utils';
import { chordParts, isChord, isChordLine, isColonLabel, isSectionLine, transposeContent } from '../../lib/musicUtils';

interface CifraRendererProps {
    content?: string | null;
    transpose?: number;
    /** Escrever os acordes transpostos com bemol (F, Bb...) em vez de sustenido. */
    flats?: boolean;
    fontSize?: number;
    showChords?: boolean;
    className?: string;
}

/**
 * Mostra a cifra com os acordes destacados. Entende os dois formatos comuns:
 * - acordes na linha de cima da letra (alinhamento por espaços é preservado)
 * - acordes entre colchetes no meio da letra: "Noite [G]feliz"
 * Linhas como [Intro] ou [Refrão] viram rótulos de seção.
 */
export const CifraRenderer = ({
    content,
    transpose = 0,
    flats = false,
    fontSize = 16,
    showChords = true,
    className,
}: CifraRendererProps) => {
    // Texto pode vir vazio enquanto a cifra completa ainda carrega
    const lines = useMemo(() => transposeContent(content ?? '', transpose, flats).split('\n'), [content, transpose, flats]);

    const chordClass = 'text-primary-600 dark:text-primary-300 font-bold';

    return (
        <div className={cn('font-mono leading-relaxed select-text', className)} style={{ fontSize: `${fontSize}px` }}>
            {lines.map((line, i) => {
                if (!line.trim()) return <div key={i} className="h-[1em]" />;

                // Rótulo de seção: [Intro], [Refrão]...
                if (isSectionLine(line)) {
                    return (
                        <div key={i} className="font-sans text-[0.72em] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 mt-3 mb-1">
                            {line.trim().slice(1, -1)}
                        </div>
                    );
                }

                // Linha só de acordes: mantém os espaços para alinhar com a letra
                if (isChordLine(line)) {
                    if (!showChords) {
                        // Modo cantor: some com os acordes, mas o rótulo da linha ("[Intro] G D") continua
                        const labels = line.trim().split(/\s+/).filter(t => (/^\[[^\]]+\]$/.test(t) && !isChord(t.slice(1, -1))) || isColonLabel(t));
                        if (!labels.length) return null;
                        return (
                            <div key={i} className="font-sans text-[0.72em] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 mt-3 mb-1">
                                {labels.map(l => l.replace(/^\[|\]$|:$/g, '')).join(' · ')}
                            </div>
                        );
                    }
                    return (
                        <div key={i} className="whitespace-pre leading-[1.6]">
                            {line.split(/(\s+)/).map((part, j) => {
                                if (!part.trim()) return part;
                                const bracket = part.match(/^\[([^\]]+)\]$/);
                                if (bracket && !isChord(bracket[1])) {
                                    return <span key={j} className="font-sans text-[0.72em] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">{bracket[1]}</span>;
                                }
                                const chord = chordParts(part);
                                if (chord) {
                                    const [pre, name, post] = chord;
                                    return <span key={j}>{pre && <span className="text-gray-400">{pre}</span>}<span className={chordClass}>{name}</span>{post && <span className="text-gray-400">{post}</span>}</span>;
                                }
                                return <span key={j} className="text-gray-400">{part}</span>;
                            })}
                        </div>
                    );
                }

                // Só letra: tira os acordes entre colchetes e os espaços que só serviam para alinhar com os acordes
                if (!showChords) {
                    const text = line.replace(/\[([^\]]+)\]/g, (m, c) => (isChord(c) ? '' : m)).replace(/\s+/g, ' ').trim();
                    return <div key={i} className="whitespace-pre-wrap leading-[1.6]">{text}</div>;
                }

                // Letra, possivelmente com acordes entre colchetes no meio
                const parts = line.split(/(\[[^\]]+\])/g);
                const hasInline = parts.some(p => p.startsWith('[') && isChord(p.slice(1, -1)));
                return (
                    <div key={i} className={cn('whitespace-pre-wrap', hasInline ? 'leading-[2.6em]' : 'leading-[1.6]')}>
                        {parts.map((part, j) => {
                            if (part.startsWith('[') && part.endsWith(']') && isChord(part.slice(1, -1))) {
                                if (!showChords) return null;
                                return (
                                    <span key={j} className={cn('inline-block relative -top-[0.9em] h-0 mr-0.5 select-none', chordClass)}>
                                        {part.slice(1, -1)}
                                    </span>
                                );
                            }
                            return <span key={j}>{part}</span>;
                        })}
                    </div>
                );
            })}
        </div>
    );
};
