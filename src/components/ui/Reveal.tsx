import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from 'react';
import { cn } from '../../lib/utils';

/** Faz o bloco "subir" suavemente quando entra na tela (uma vez só). */
export const Reveal = ({ children, className, delay = 0, as: Tag = 'div' }: {
    children: ReactNode;
    className?: string;
    /** Atraso em ms, para escalonar itens lado a lado */
    delay?: number;
    as?: ElementType;
}) => {
    const ref = useRef<HTMLElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        if (!('IntersectionObserver' in window)) { el.classList.add('is-in'); return; }
        const io = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) { el.classList.add('is-in'); io.disconnect(); }
        }, { rootMargin: '0px 0px -10% 0px' });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    return (
        <Tag ref={ref} className={cn('reveal', className)} style={{ '--d': `${delay}ms` } as CSSProperties}>
            {children}
        </Tag>
    );
};
