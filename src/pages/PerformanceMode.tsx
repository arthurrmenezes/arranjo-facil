import { useState, useEffect, useRef } from 'react';
import { useEscape } from '../lib/useEscape';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Pause } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui/Button';
import { CifraRenderer } from '../components/cifra/CifraRenderer';
import { transposeKey, flatsFor, getSemitoneDifference } from '../lib/musicUtils';
import { keysFor } from '../lib/constants';


export const PerformanceMode = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { cifras, fetchCifra } = useStore();

    // A cifra completa vem da API (ou da cópia offline). Sem isto, abrir o link direto ou recarregar deixava a tela em branco.
    useEffect(() => { if (id) fetchCifra(id); }, [id, fetchCifra]);

    const cifra = cifras.find(c => c.id === id);

    const [transpose, setTranspose] = useState(0);
    const [fontSize, setFontSize] = useState(24); // Larger default for performance
    const [isPlaying, setIsPlaying] = useState(false);
    const [scrollSpeed, setScrollSpeed] = useState(1); // 1-10
    const [showControls, setShowControls] = useState(true);
    const [showKeySelector, setShowKeySelector] = useState(false);
    useEscape(showKeySelector, () => setShowKeySelector(false));

    const handleKeySelect = (targetKey: string) => {
        if (!cifra) return;
        const diff = getSemitoneDifference(cifra.originalKey, targetKey);
        setTranspose(diff);
        setShowKeySelector(false);
    };

    const currentKey = cifra ? transposeKey(cifra.originalKey, transpose) : '';

    const scrollInterval = useRef<number | null>(null);
    const scrollAccumulator = useRef(0);

    useEffect(() => {
        if (isPlaying) {
            scrollInterval.current = window.setInterval(() => {
                scrollAccumulator.current += scrollSpeed;
                if (scrollAccumulator.current >= 1) {
                    const pixelsToScroll = Math.floor(scrollAccumulator.current);
                    window.scrollBy(0, pixelsToScroll);
                    scrollAccumulator.current -= pixelsToScroll;
                }
            }, 50);
        } else {
            if (scrollInterval.current) {
                clearInterval(scrollInterval.current);
            }
        }
        return () => {
            if (scrollInterval.current) clearInterval(scrollInterval.current);
        };
    }, [isPlaying, scrollSpeed]);

    // Hide controls after inactivity
    useEffect(() => {
        let timeout: number;
        const handleMouseMove = () => {
            setShowControls(true);
            clearTimeout(timeout);
            timeout = window.setTimeout(() => {
                if (isPlaying) setShowControls(false);
            }, 3000);
        };

        window.addEventListener('mousemove', handleMouseMove);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            clearTimeout(timeout);
        };
    }, [isPlaying]);

    if (!cifra || cifra.content == null) return <div className="min-h-screen flex items-center justify-center bg-dark-bg text-gray-300">Carregando cifra...</div>;

    return (
        <div className="min-h-screen bg-white dark:bg-black text-gray-900 dark:text-gray-100">
            {/* Floating Header/Controls */}
            <div
                className={`fixed top-0 left-0 right-0 p-4 bg-white/90 dark:bg-black/90 backdrop-blur transition-transform duration-300 z-50 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between ${showControls ? 'translate-y-0' : '-translate-y-full'
                    }`}
            >
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
                        <ArrowLeft className="h-6 w-6" />
                    </Button>
                    <div>
                        <h1 className="text-xl font-bold leading-tight">{cifra.title}</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{cifra.artist}</p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    {/* Transpose */}
                    {/* Transpose */}
                    <div className="relative">
                        <button
                            onClick={() => setShowKeySelector(!showKeySelector)}
                            className="flex items-center gap-2 bg-gray-100 dark:bg-gray-800 rounded-lg px-3 py-2 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                        >
                            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Tom:</span>
                            <span className="font-bold text-primary-600 min-w-[1.5rem] text-center">
                                {currentKey}
                            </span>
                        </button>

                        {showKeySelector && (
                            <>
                                <div
                                    className="fixed inset-0 z-10"
                                    onClick={() => setShowKeySelector(false)}
                                />
                                <div className="absolute top-full left-0 mt-2 p-2 bg-white dark:bg-dark-surface rounded-xl shadow-xl border border-gray-100 dark:border-dark-border z-20 w-64 grid grid-cols-4 gap-1">
                                    {keysFor(cifra.originalKey).map(key => (
                                        <button
                                            key={key}
                                            onClick={() => handleKeySelect(key)}
                                            className={`
                                                p-2 rounded-lg text-sm font-medium transition-colors
                                                ${key === currentKey
                                                    ? 'bg-primary-50 text-primary-600 dark:bg-primary-900/20 dark:text-primary-400'
                                                    : 'hover:bg-gray-50 dark:hover:bg-white/5 text-gray-700 dark:text-gray-300'
                                                }
                                            `}
                                        >
                                            {key}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>

                    {/* Font Size */}
                    <div className="hidden md:flex items-center gap-2 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
                        <button onClick={() => setFontSize(s => Math.max(16, s - 2))} className="p-2 font-bold text-sm">A-</button>
                        <button onClick={() => setFontSize(s => Math.min(48, s + 2))} className="p-2 font-bold text-lg">A+</button>
                    </div>

                    {/* Scroll Speed */}
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase text-gray-400">Speed</span>
                        <input
                            type="range"
                            min="0.1"
                            max="5"
                            step="0.1"
                            value={scrollSpeed}
                            onChange={(e) => setScrollSpeed(parseFloat(e.target.value))}
                            className="w-24 accent-primary-600"
                        />
                    </div>

                    <Button
                        variant={isPlaying ? "secondary" : "primary"}
                        size="lg"
                        className="w-32"
                        leftIcon={isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                        onClick={() => setIsPlaying(!isPlaying)}
                    >
                        {isPlaying ? 'Pausar' : 'Rolar'}
                    </Button>
                </div>
            </div>

            {/* Content Area */}
            <div className="container mx-auto px-4 py-32 min-h-screen">
                <div className="max-w-4xl mx-auto">
                    <CifraRenderer
                        content={cifra.content}
                        transpose={transpose}
                        flats={flatsFor(cifra.originalKey, transpose)}
                        fontSize={fontSize}
                        showChords={true}
                    />
                </div>
            </div>
        </div>
    );
};
