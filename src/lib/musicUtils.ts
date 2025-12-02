export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];



export function transposeChord(chord: string, semitones: number): string {
    // Regex to separate root note from the rest of the chord (e.g., "C#m7" -> "C#" and "m7")
    // Matches A-G, optional # or b
    const match = chord.match(/^([A-G][#b]?)(.*)$/);
    if (!match) return chord;

    const root = match[1];
    const suffix = match[2];

    // Find index in both arrays
    let index = NOTES.indexOf(root);
    if (index === -1) index = NOTES_FLAT.indexOf(root);
    if (index === -1) return chord; // Unknown chord root

    // Calculate new index
    let newIndex = (index + semitones) % 12;
    if (newIndex < 0) newIndex += 12;

    // Decide whether to use sharp or flat notation for the result
    // For simplicity, we'll default to sharps unless we have context.

    return NOTES[newIndex] + suffix;
}

export function transposeContent(content: string, semitones: number): string {
    if (semitones === 0) return content;

    // Pattern to find chords in brackets: [C], [Am7], etc.
    return content.replace(/\[([A-Za-z0-9#/]+)\]/g, (_, chord) => {
        // Handle slash chords like C/G
        if (chord.includes('/')) {
            const parts = chord.split('/');
            const transposedRoot = transposeChord(parts[0], semitones);
            const transposedBass = transposeChord(parts[1], semitones);
            return `[${transposedRoot}/${transposedBass}]`;
        }
        return `[${transposeChord(chord, semitones)}]`;
    });
}

export function parseLines(content: string): string[] {
    return content.split('\n');
}

export function getSemitoneDifference(originalKey: string, targetKey: string): number {
    let index1 = NOTES.indexOf(originalKey);
    if (index1 === -1) index1 = NOTES_FLAT.indexOf(originalKey);

    let index2 = NOTES.indexOf(targetKey);
    if (index2 === -1) index2 = NOTES_FLAT.indexOf(targetKey);

    if (index1 === -1 || index2 === -1) return 0;

    let diff = index2 - index1;
    // Normalize to -6 to +5 range for cleaner transposition
    if (diff > 6) diff -= 12;
    if (diff < -6) diff += 12;

    return diff;
}
