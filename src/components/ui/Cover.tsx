import { ListMusic, Music } from 'lucide-react';
import { mediaUrl } from '../../lib/media';
import { cn } from '../../lib/utils';

// Pares de cores para capas geradas (escolhidos pelo id: a mesma playlist tem sempre a mesma capa)
const GRADIENTS = [
    'from-teal-400 to-emerald-600',
    'from-violet-400 to-indigo-600',
    'from-rose-400 to-orange-500',
    'from-amber-300 to-rose-500',
    'from-sky-400 to-blue-600',
    'from-fuchsia-400 to-purple-600',
    'from-lime-300 to-teal-600',
    'from-orange-300 to-red-500',
];

const hash = (s: string) => {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
};

interface Props {
    id: string;
    title: string;
    src?: string | null;
    kind?: 'playlist' | 'music';
    className?: string;
    /** Mostra a inicial do título na capa gerada */
    showInitial?: boolean;
}

/** Capa de playlist/cifra: a foto enviada ou um gradiente colorido gerado a partir do id. */
export const Cover = ({ id, title, src, kind = 'playlist', className, showInitial = true }: Props) => {
    const url = mediaUrl(src);
    if (url) {
        return <img src={url} alt={title} loading="lazy" className={cn('object-cover', className)} />;
    }
    const Icon = kind === 'playlist' ? ListMusic : Music;
    return (
        <div className={cn('relative overflow-hidden bg-gradient-to-br flex items-center justify-center text-white', GRADIENTS[hash(id) % GRADIENTS.length], className)} aria-hidden>
            <div className="absolute -right-4 -bottom-4 h-2/3 w-2/3 rounded-full bg-white/15" />
            <div className="absolute -left-6 -top-6 h-1/2 w-1/2 rounded-full bg-black/10" />
            {showInitial && title ? (
                <span className="relative font-display font-bold text-[2.2em] leading-none drop-shadow-sm">{title.trim()[0]?.toUpperCase()}</span>
            ) : (
                <Icon className="relative h-1/3 w-1/3 opacity-90" />
            )}
        </div>
    );
};
