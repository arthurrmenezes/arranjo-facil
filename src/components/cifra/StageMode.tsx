import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Pause, SkipBack, SkipForward, Maximize, Minimize, MicVocal, ChevronRight, Keyboard } from 'lucide-react';
import type { Cifra } from '../../types';
import { Button } from '../ui/Button';
import { CifraRenderer } from './CifraRenderer';
import { KeyControls } from './KeyControls';
import { Metronome } from './Metronome';
import { ReferenceLink } from './ReferenceLink';
import { useKeyState } from '../../lib/useKeyState';
import { useWakeLock } from '../../lib/useWakeLock';
import { usePageTitle } from '../../lib/usePageTitle';
import { transposeKey } from '../../lib/musicUtils';
import { cn } from '../../lib/utils';

export interface StageSong {
    cifra: Cifra;
    /** Tom definido para esta música na playlist (o que soa) */
    playlistKey?: string | null;
}

interface StageModeProps {
    songs: StageSong[];
    index: number;
    onIndexChange: (index: number) => void;
    /** Nome da playlist, quando for um repertório */
    setTitle?: string;
}

/** Preferências do palco ficam no aparelho: quem toca sempre com letra grande não precisa ajustar toda vez. */
const stored = <T,>(key: string, fallback: T): T => {
    try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v) as T; } catch { return fallback; }
};
const store = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* modo privado */ } };

const soundingKeyOf = (song: StageSong) => song.playlistKey || transposeKey(song.cifra.originalKey, song.cifra.capo ?? 0);

const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
const atTop = () => window.scrollY <= 4;

/** Teclas vindas de um campo (select do capo, por exemplo) não devem virar comando do palco. */
const isTyping = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
};

/**
 * Modo palco: tela sempre acesa, tela cheia, rolagem automática, pedal Bluetooth e teclado
 * (setas e PageUp/PageDown), deslizar para trocar de música, "A seguir" com o tom e metrônomo.
 */
export const StageMode = ({ songs, index, onIndexChange, setTitle }: StageModeProps) => {
    const navigate = useNavigate();
    const [fontSize, setFontSize] = useState(() => stored('stage:fontSize', 24));
    const [singer, setSinger] = useState(() => stored('stage:singer', false));
    const [scrollSpeed, setScrollSpeed] = useState(() => stored('stage:scrollSpeed', 1));
    const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement);

    useEffect(() => store('stage:fontSize', fontSize), [fontSize]);
    useEffect(() => store('stage:singer', singer), [singer]);
    useEffect(() => store('stage:scrollSpeed', scrollSpeed), [scrollSpeed]);

    useWakeLock(true);

    useEffect(() => {
        const onChange = () => setFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    // Sai da tela cheia ao fechar o modo palco
    useEffect(() => () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }, []);

    const toggleFullscreen = useCallback(() => {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen().catch(() => {});
    }, []);

    const song = songs[index];
    const next = songs[index + 1];
    const hasPrev = index > 0;
    const hasNext = index < songs.length - 1;

    const go = useCallback((i: number) => {
        if (i < 0 || i >= songs.length) return;
        onIndexChange(i);
        window.scrollTo(0, 0);
    }, [songs.length, onIndexChange]);

    usePageTitle(song ? `${song.cifra.title} · Palco` : 'Palco');

    if (!song) return null;

    return (
        <StageSongView
            key={song.cifra.id}
            song={song}
            position={songs.length > 1 ? `${index + 1}/${songs.length}` : undefined}
            setTitle={setTitle}
            next={next}
            hasPrev={hasPrev}
            hasNext={hasNext}
            onPrev={() => go(index - 1)}
            onNext={() => go(index + 1)}
            onBack={() => navigate(-1)}
            fontSize={fontSize}
            setFontSize={setFontSize}
            singer={singer}
            setSinger={setSinger}
            scrollSpeed={scrollSpeed}
            setScrollSpeed={setScrollSpeed}
            fullscreen={fullscreen}
            canFullscreen={document.fullscreenEnabled}
            toggleFullscreen={toggleFullscreen}
        />
    );
};

interface StageSongViewProps {
    song: StageSong;
    position?: string;
    setTitle?: string;
    next?: StageSong;
    hasPrev: boolean;
    hasNext: boolean;
    onPrev: () => void;
    onNext: () => void;
    onBack: () => void;
    fontSize: number;
    setFontSize: (f: (s: number) => number) => void;
    singer: boolean;
    setSinger: (f: (s: boolean) => boolean) => void;
    scrollSpeed: number;
    setScrollSpeed: (s: number) => void;
    fullscreen: boolean;
    canFullscreen: boolean;
    toggleFullscreen: () => void;
}

/** Uma música no palco. Montado de novo a cada música (key), então tom, capo e rolagem recomeçam. */
const StageSongView = ({
    song, position, setTitle, next, hasPrev, hasNext, onPrev, onNext, onBack,
    fontSize, setFontSize, singer, setSinger, scrollSpeed, setScrollSpeed,
    fullscreen, canFullscreen, toggleFullscreen,
}: StageSongViewProps) => {
    const { cifra } = song;
    const keyState = useKeyState(cifra, song.playlistKey);
    const [isPlaying, setIsPlaying] = useState(false);
    const [showControls, setShowControls] = useState(true);
    const [showHelp, setShowHelp] = useState(false);

    // Rolagem automática
    useEffect(() => {
        if (!isPlaying) return;
        let acc = 0;
        const id = window.setInterval(() => {
            acc += scrollSpeed;
            if (acc >= 1) {
                const px = Math.floor(acc);
                window.scrollBy(0, px);
                acc -= px;
            }
            if (atBottom()) setIsPlaying(false);
        }, 50);
        return () => window.clearInterval(id);
    }, [isPlaying, scrollSpeed]);

    // Controles somem depois de 3 s rolando sozinho; voltam ao mexer o mouse ou tocar na tela
    useEffect(() => {
        let timeout: number;
        const wake = () => {
            setShowControls(true);
            window.clearTimeout(timeout);
            timeout = window.setTimeout(() => { if (isPlaying) setShowControls(false); }, 3000);
        };
        wake();
        window.addEventListener('mousemove', wake);
        window.addEventListener('touchstart', wake, { passive: true });
        return () => {
            window.removeEventListener('mousemove', wake);
            window.removeEventListener('touchstart', wake);
            window.clearTimeout(timeout);
        };
    }, [isPlaying]);

    // Teclado e pedal Bluetooth (os pedais mandam setas ou PageUp/PageDown).
    // Descer no fim da música passa para a próxima; subir no topo volta para a anterior.
    const latest = useRef({ hasPrev, hasNext, onPrev, onNext });
    useEffect(() => { latest.current = { hasPrev, hasNext, onPrev, onNext }; });
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
            const page = window.innerHeight * 0.8;
            const l = latest.current;
            switch (e.key) {
                case 'ArrowDown': case 'PageDown':
                    e.preventDefault();
                    if (atBottom() && l.hasNext) l.onNext(); else window.scrollBy({ top: page, behavior: 'smooth' });
                    break;
                case 'ArrowUp': case 'PageUp':
                    e.preventDefault();
                    if (atTop() && l.hasPrev) l.onPrev(); else window.scrollBy({ top: -page, behavior: 'smooth' });
                    break;
                case 'ArrowRight': if (l.hasNext) { e.preventDefault(); l.onNext(); } break;
                case 'ArrowLeft': if (l.hasPrev) { e.preventDefault(); l.onPrev(); } break;
                case ' ': e.preventDefault(); setIsPlaying(p => !p); break;
                case '+': case '=': setFontSize(s => Math.min(48, s + 2)); break;
                case '-': setFontSize(s => Math.max(14, s - 2)); break;
                case 'f': case 'F': if (canFullscreen) toggleFullscreen(); break;
                case 'l': case 'L': setSinger(s => !s); break;
                case '?': setShowHelp(h => !h); break;
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [canFullscreen, toggleFullscreen, setFontSize, setSinger]);

    // Deslizar para os lados troca de música (só se o gesto for bem horizontal, para não brigar com a rolagem)
    const touch = useRef<{ x: number; y: number } | null>(null);
    const onTouchStart = (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
    const onTouchEnd = (e: React.TouchEvent) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 2) return;
        if (dx < 0 && hasNext) onNext();
        if (dx > 0 && hasPrev) onPrev();
    };

    const nextKey = next ? soundingKeyOf(next) : null;
    const iconBtn = 'p-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors';

    return (
        <div className="min-h-screen bg-white dark:bg-black text-gray-900 dark:text-gray-100" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <header
                className={cn(
                    'fixed top-0 left-0 right-0 px-3 py-2 md:p-4 bg-white/90 dark:bg-black/90 backdrop-blur transition-transform duration-300 z-50 border-b border-gray-200 dark:border-gray-800',
                    'flex flex-wrap items-center justify-between gap-x-4 gap-y-2',
                    showControls ? 'translate-y-0' : '-translate-y-full',
                )}
            >
                <div className="flex items-center gap-3 min-w-0">
                    <Button variant="ghost" size="icon" onClick={onBack} aria-label="Sair do modo palco">
                        <ArrowLeft className="h-6 w-6" />
                    </Button>
                    <div className="min-w-0">
                        <h1 className="text-lg md:text-xl font-bold leading-tight truncate">{cifra.title}</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
                            {cifra.artist}{position && <> • {position}</>}{setTitle && <> • {setTitle}</>}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 md:gap-3">
                    {position && (
                        <div className="flex items-center">
                            <Button variant="ghost" size="icon" onClick={onPrev} disabled={!hasPrev} aria-label="Música anterior">
                                <SkipBack className="h-5 w-5" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={onNext} disabled={!hasNext} aria-label="Próxima música">
                                <SkipForward className="h-5 w-5" />
                            </Button>
                        </div>
                    )}

                    {!singer && <KeyControls originalKey={cifra.originalKey} keyState={keyState} tone="muted" />}

                    <button
                        type="button"
                        onClick={() => setSinger(s => !s)}
                        aria-pressed={singer}
                        title="Modo cantor: só a letra (tecla L)"
                        className={cn(iconBtn, 'flex items-center gap-1.5 text-sm font-medium', singer && 'bg-primary-600 text-white hover:bg-primary-700 dark:bg-primary-600 dark:hover:bg-primary-700')}
                    >
                        <MicVocal className="h-4 w-4" />
                        <span className="hidden sm:inline">Só letra</span>
                    </button>

                    <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
                        <button type="button" onClick={() => setFontSize(s => Math.max(14, s - 2))} className="px-2 py-1.5 font-bold text-sm" aria-label="Diminuir a letra">A-</button>
                        <button type="button" onClick={() => setFontSize(s => Math.min(48, s + 2))} className="px-2 py-1.5 font-bold text-lg leading-none" aria-label="Aumentar a letra">A+</button>
                    </div>

                    {cifra.bpm ? <Metronome bpm={cifra.bpm} /> : null}

                    <div className="hidden md:flex items-center gap-2">
                        <label htmlFor="scroll-speed" className="text-xs font-bold uppercase text-gray-400">Velocidade</label>
                        <input
                            id="scroll-speed"
                            type="range"
                            min="0.1"
                            max="5"
                            step="0.1"
                            value={scrollSpeed}
                            onChange={e => setScrollSpeed(parseFloat(e.target.value))}
                            className="w-24 accent-primary-600"
                        />
                    </div>

                    <Button
                        variant={isPlaying ? 'secondary' : 'primary'}
                        leftIcon={isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                        onClick={() => setIsPlaying(p => !p)}
                        title="Rolagem automática (barra de espaço)"
                    >
                        {isPlaying ? 'Pausar' : 'Rolar'}
                    </Button>

                    {canFullscreen && (
                        <button type="button" onClick={toggleFullscreen} className={iconBtn} aria-label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'} title="Tela cheia (tecla F)">
                            {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
                        </button>
                    )}
                    <button type="button" onClick={() => setShowHelp(h => !h)} className={cn(iconBtn, 'hidden md:block')} aria-label="Atalhos de teclado e pedal" aria-expanded={showHelp}>
                        <Keyboard className="h-5 w-5" />
                    </button>
                </div>

                {showHelp && (
                    <div className="w-full text-sm text-gray-600 dark:text-gray-300 grid sm:grid-cols-2 gap-x-6 gap-y-1 pt-2 border-t border-gray-200 dark:border-gray-800">
                        <span><b>↓ / PageDown</b> desce a tela; no fim, próxima música</span>
                        <span><b>↑ / PageUp</b> sobe; no topo, música anterior</span>
                        <span><b>→ / ←</b> próxima / anterior</span>
                        <span><b>Espaço</b> rolagem automática</span>
                        <span><b>+ / −</b> tamanho da letra · <b>L</b> só letra · <b>F</b> tela cheia</span>
                        <span>No celular: deslize para os lados para trocar de música</span>
                    </div>
                )}
            </header>

            <main className="container mx-auto px-4 pt-36 md:pt-32 pb-40 min-h-screen">
                <div className="max-w-4xl mx-auto">
                    {(cifra.referenceUrl || (!singer && keyState.capo > 0)) && (
                        <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 items-center text-sm text-gray-500 dark:text-gray-400">
                            {!singer && keyState.capo > 0 && <span>Capotraste na <b className="text-gray-900 dark:text-gray-100">{keyState.capo}ª casa</b></span>}
                            <ReferenceLink url={cifra.referenceUrl} />
                        </div>
                    )}
                    <CifraRenderer
                        content={cifra.content}
                        transpose={keyState.chordShift}
                        flats={keyState.flats}
                        fontSize={fontSize}
                        showChords={!singer}
                    />

                    {next && (
                        <button
                            type="button"
                            onClick={onNext}
                            className="mt-16 w-full flex items-center justify-between gap-4 p-5 rounded-2xl border border-gray-200 dark:border-gray-800 hover:border-primary-500 text-left transition-colors"
                        >
                            <span>
                                <span className="block text-xs font-semibold uppercase tracking-wider text-gray-500">A seguir</span>
                                <span className="block text-xl font-bold">{next.cifra.title}</span>
                                <span className="block text-gray-500 dark:text-gray-400">{next.cifra.artist} · Tom {nextKey}</span>
                            </span>
                            <ChevronRight className="h-8 w-8 text-primary-600 shrink-0" />
                        </button>
                    )}
                </div>
            </main>

            {next && (
                <button
                    type="button"
                    onClick={onNext}
                    className={cn(
                        'fixed bottom-4 right-4 z-40 flex items-center gap-2 max-w-[80vw] rounded-full pl-4 pr-3 py-2 shadow-lg',
                        'bg-white/90 dark:bg-gray-900/90 backdrop-blur border border-gray-200 dark:border-gray-700 text-sm transition-opacity',
                        showControls ? 'opacity-100' : 'opacity-40',
                    )}
                    aria-label={`Próxima: ${next.cifra.title}, tom ${nextKey}`}
                >
                    <span className="text-gray-500 dark:text-gray-400 shrink-0">A seguir:</span>
                    <span className="font-semibold truncate">{next.cifra.title}</span>
                    <span className="font-bold text-primary-600 dark:text-primary-400 shrink-0">{nextKey}</span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                </button>
            )}
        </div>
    );
};
