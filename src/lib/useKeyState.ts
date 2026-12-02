import { useState } from 'react';
import { flatsFor, getSemitoneDifference, transposeKey } from './musicUtils';

interface KeyedCifra {
    originalKey: string;
    capo?: number;
}

/**
 * Tom e capotraste de uma cifra na tela.
 *
 * Os acordes escritos estão em `originalKey` e são tocados com o capo salvo (`cifra.capo`), então o
 * tom que soa é originalKey + capo. Quem toca escolhe o tom que quer ouvir e onde pôr o capo; os acordes
 * mostrados são as formas para esse capo. Sem capo nenhum, é a transposição de sempre.
 *
 * Use com `key={cifra.id}` no componente para recomeçar ao trocar de música.
 */
export function useKeyState(cifra: KeyedCifra, initialSoundingKey?: string | null) {
    const savedCapo = cifra.capo ?? 0;
    const originalSounding = transposeKey(cifra.originalKey, savedCapo);

    // Semitons do tom que soa em relação ao tom original que soa
    const [transpose, setTranspose] = useState(() => initialSoundingKey ? getSemitoneDifference(originalSounding, initialSoundingKey) : 0);
    // Cifra escrita para capo: num tom diferente (o da playlist), move o capo e mantém as formas escritas,
    // como faz quem toca (Noite Feliz em formas de G com capo 3; pedida em A → capo 2, ainda em G).
    const [capo, setCapo] = useState(() => {
        if (!savedCapo || !initialSoundingKey) return savedCapo;
        return (((getSemitoneDifference(cifra.originalKey, initialSoundingKey)) % 12) + 12) % 12;
    });

    const soundingKey = transposeKey(originalSounding, transpose);
    // Quanto os acordes escritos andam: o tom novo, menos o capo novo, mais o capo com que foram escritos
    const chordShift = transpose + savedCapo - capo;
    const shapeKey = transposeKey(cifra.originalKey, chordShift);

    return {
        transpose,
        capo,
        setCapo,
        soundingKey,
        shapeKey,
        chordShift,
        flats: flatsFor(cifra.originalKey, chordShift),
        selectKey: (target: string) => setTranspose(getSemitoneDifference(originalSounding, target)),
    };
}

export type KeyState = ReturnType<typeof useKeyState>;
