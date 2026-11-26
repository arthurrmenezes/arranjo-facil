import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * Faixa horizontal rolável (estilo Spotify) com setas nas laterais.
 * As setas só aparecem quando há conteúdo escondido daquele lado.
 */
export const ScrollRow = ({ children, className }: { children: ReactNode; className?: string }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [canLeft, setCanLeft] = useState(false);
    const [canRight, setCanRight] = useState(false);

    const update = () => {
        const el = ref.current;
        if (!el) return;
        setCanLeft(el.scrollLeft > 4);
        setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };

    useEffect(() => {
        update();
        const el = ref.current;
        if (!el) return;
        const ro = new ResizeObserver(update);
        ro.observe(el);
        return () => ro.disconnect();
    }, [children]);

    const scroll = (dir: 1 | -1) => {
        const el = ref.current;
        if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
    };

    const Arrow = ({ dir }: { dir: 1 | -1 }) => (
        <button
            type="button"
            onClick={() => scroll(dir)}
            aria-label={dir === 1 ? 'Ver mais à direita' : 'Voltar'}
            className={cn(
                'hidden md:flex absolute top-1/2 -translate-y-1/2 z-10 h-10 w-10 items-center justify-center rounded-full',
                'bg-white/95 dark:bg-dark-surface/95 border border-gray-200 dark:border-dark-border shadow-lift',
                'text-gray-700 dark:text-gray-200 hover:text-primary-700 hover:scale-105 transition',
                dir === 1 ? '-right-4' : '-left-4'
            )}
        >
            {dir === 1 ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
        </button>
    );

    return (
        <div className="relative">
            {canLeft && <Arrow dir={-1} />}
            <div ref={ref} onScroll={update} className={cn('scroll-row', className)}>
                {children}
            </div>
            {canRight && <Arrow dir={1} />}
        </div>
    );
};
