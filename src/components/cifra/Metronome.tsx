import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { cn } from '../../lib/utils';

interface MetronomeProps {
    bpm: number;
    /** Batidas por compasso; a primeira é destacada */
    beats?: number;
}

/**
 * Metrônomo visual: uma bolinha por tempo do compasso acende no andamento da música.
 * O som (clique curto) é opcional e começa desligado, para não vazar no microfone.
 */
export const Metronome = ({ bpm, beats = 4 }: MetronomeProps) => {
    const [running, setRunning] = useState(false);
    const [sound, setSound] = useState(false);
    const [beat, setBeat] = useState(-1);
    const audio = useRef<AudioContext | null>(null);

    useEffect(() => {
        if (!running) return;
        let count = 0;
        const tick = () => {
            const b = count % beats;
            setBeat(b);
            if (sound && audio.current) {
                const ctx = audio.current;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.frequency.value = b === 0 ? 1500 : 1000;
                gain.gain.setValueAtTime(0.25, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.05);
                osc.connect(gain).connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.06);
            }
            count++;
        };
        tick();
        const id = window.setInterval(tick, 60000 / bpm);
        return () => { window.clearInterval(id); setBeat(-1); };
    }, [running, sound, bpm, beats]);

    useEffect(() => () => { audio.current?.close().catch(() => {}); }, []);

    const toggleSound = () => {
        // O navegador só libera o áudio depois de um clique
        if (!audio.current) audio.current = new AudioContext();
        audio.current.resume().catch(() => {});
        setSound(s => !s);
    };

    return (
        <div className="flex items-center gap-2">
            <button
                type="button"
                onClick={() => setRunning(r => !r)}
                aria-pressed={running}
                aria-label={running ? 'Parar metrônomo' : `Ligar metrônomo em ${bpm} BPM`}
                className={cn(
                    'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    running ? 'bg-primary-600 text-white' : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700',
                )}
            >
                <span className="flex gap-1" aria-hidden="true">
                    {Array.from({ length: beats }, (_, i) => (
                        <span
                            key={i}
                            className={cn(
                                'h-2.5 w-2.5 rounded-full transition-colors duration-75',
                                beat === i
                                    ? (i === 0 ? 'bg-amber-400' : running ? 'bg-white' : 'bg-primary-500')
                                    : running ? 'bg-white/30' : 'bg-gray-300 dark:bg-gray-600',
                            )}
                        />
                    ))}
                </span>
                <span className="tabular-nums">{bpm}</span>
            </button>
            {running && (
                <button
                    type="button"
                    onClick={toggleSound}
                    aria-pressed={sound}
                    aria-label={sound ? 'Desligar o som do metrônomo' : 'Ligar o som do metrônomo'}
                    className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700"
                >
                    {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>
            )}
        </div>
    );
};
