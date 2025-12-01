import { useMemo } from 'react';
import { cn } from '../../lib/utils';
import { transposeContent } from '../../lib/musicUtils';

interface CifraRendererProps {
    content: string;
    transpose?: number; // Semitones
    fontSize?: number; // Base font size in px
    columns?: 1 | 2; // Number of columns (not implemented in this simple version, but good for API)
    showChords?: boolean;
}

export const CifraRenderer = ({
    content,
    transpose = 0,
    fontSize = 16,
    showChords = true,
}: CifraRendererProps) => {

    const transposedContent = useMemo(() => {
        return transposeContent(content, transpose);
    }, [content, transpose]);

    const lines = transposedContent.split('\n');

    // Helper to parse a line into segments of (chord + text) or just text
    const parseLine = (line: string) => {
        // Split by chord brackets [Chord]
        // Example: "When the [C]night has come" -> ["When the ", "[C]", "night has come"]
        const parts = line.split(/(\[[^\]]+\])/g);

        return parts.map((part, index) => {
            if (part.startsWith('[') && part.endsWith(']')) {
                const chord = part.slice(1, -1);
                return { type: 'chord', content: chord, key: index };
            }
            return { type: 'text', content: part, key: index };
        });
    };

    return (
        <div
            className={cn("font-mono whitespace-pre-wrap leading-relaxed select-text")}
            style={{ fontSize: `${fontSize}px` }}
        >
            {lines.map((line, i) => {
                if (!line.trim()) return <div key={i} className="h-4" />; // Empty line spacer

                const segments = parseLine(line);

                return (
                    <div key={i} className="mb-1 leading-[2.5em]">
                        {segments.map((segment) => {
                            if (segment.type === 'chord') {
                                if (!showChords) return null;
                                return (
                                    <span
                                        key={segment.key}
                                        className="inline-block relative -top-[0.8em] h-0 text-primary-600 font-bold mr-1 select-none"
                                    >
                                        {segment.content}
                                    </span>
                                );
                            }
                            return <span key={segment.key}>{segment.content}</span>;
                        })}
                    </div>
                );
            })}
        </div>
    );
};
