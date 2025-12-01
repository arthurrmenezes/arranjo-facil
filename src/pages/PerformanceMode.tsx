import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Pause, Minus, Plus } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui/Button';
import { CifraRenderer } from '../components/cifra/CifraRenderer';

export const PerformanceMode = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { cifras } = useStore();

    const cifra = cifras.find(c => c.id === id);

    const [transpose, setTranspose] = useState(0);
    const [fontSize, setFontSize] = useState(24); // Larger default for performance
    const [isPlaying, setIsPlaying] = useState(false);
    const [scrollSpeed, setScrollSpeed] = useState(1); // 1-10
    const [showControls, setShowControls] = useState(true);

    const scrollInterval = useRef<number | null>(null);

    useEffect(() => {
        if (isPlaying) {
            scrollInterval.current = window.setInterval(() => {
                window.scrollBy(0, scrollSpeed);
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

    if (!cifra) return null;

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
                    <div className="hidden md:flex items-center gap-2 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
                        <button onClick={() => setTranspose(t => t - 1)} className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded">
                            <Minus className="h-4 w-4" />
                        </button>
                        <span className="font-bold w-8 text-center text-primary-600">
                            {transpose > 0 ? `+${transpose}` : transpose}
                        </span>
                        <button onClick={() => setTranspose(t => t + 1)} className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded">
                            <Plus className="h-4 w-4" />
                        </button>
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
                            min="1"
                            max="5"
                            step="0.5"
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
                        fontSize={fontSize}
                        showChords={true}
                    />
                </div>
            </div>
        </div>
    );
};
