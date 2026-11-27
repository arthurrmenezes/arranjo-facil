export const CATEGORIES = [
    'Sertanejo',
    'Gospel',
    'MPB',
    'Rock',
    'Pop',
    'Pagode',
    'Samba',
    'Forró',
    'Outros'
];

/** Tons maiores e menores, na grafia usual (bemol para F, Bb, Eb, Ab, Db; sustenido nos demais). */
export const KEYS_MAJOR = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const KEYS_MINOR = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
export const KEYS = [...KEYS_MAJOR, ...KEYS_MINOR];

/** Tons para escolher ao tocar: os menores para uma música em tom menor, os maiores para as demais. */
export const keysFor = (originalKey: string): string[] =>
    /^[A-G][#b]?m(?!aj)/.test(originalKey) ? KEYS_MINOR : KEYS_MAJOR;

export const TUNINGS = [
    'E A D G B E',
    'Eb Ab Db Gb Bb Eb',
    'D G C F A D',
    'Db Gb Cb Fb Ab Db',
    'C F Bb Eb G C'
];
