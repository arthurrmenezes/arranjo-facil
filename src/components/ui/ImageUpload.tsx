import { useRef, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { mediaUrl, uploadImage } from '../../lib/media';
import { useToast } from './Toast';
import { cn } from '../../lib/utils';
import { errorText } from '../../lib/errors';

interface Props {
    value?: string | null;
    onChange: (url: string | null) => void;
    kind: 'avatar' | 'cover';
    /** Conteúdo mostrado quando não há imagem */
    placeholder?: React.ReactNode;
    className?: string;
}

/** Área clicável que mostra a imagem atual e permite trocar ou remover. */
export const ImageUpload = ({ value, onChange, kind, placeholder, className }: Props) => {
    const input = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const { toast } = useToast();

    const pick = async (file?: File) => {
        if (!file) return;
        if (file.size > 15 * 1024 * 1024) { toast('Imagem muito grande (máx. 15 MB).', 'error'); return; }
        setBusy(true);
        try {
            onChange(await uploadImage(file, kind));
        } catch (e) {
            toast(errorText(e, e instanceof Error && e.message ? e.message : 'Erro ao enviar a imagem'), 'error');
        } finally {
            setBusy(false);
            if (input.current) input.current.value = '';
        }
    };

    return (
        <div className={cn('relative group', className)}>
            <button
                type="button"
                onClick={() => input.current?.click()}
                disabled={busy}
                className={cn(
                    'relative w-full h-full overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500',
                    kind === 'avatar' ? 'rounded-full' : 'rounded-xl'
                )}
                aria-label={value ? 'Trocar imagem' : 'Enviar imagem'}
            >
                {value ? (
                    <img src={mediaUrl(value)} alt="" className="w-full h-full object-cover" />
                ) : (
                    <span className="w-full h-full flex items-center justify-center text-gray-400">{placeholder}</span>
                )}
                <span className={cn(
                    'absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/50 text-white text-xs font-medium transition-opacity',
                    busy ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                )}>
                    {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
                    {busy ? 'Enviando...' : value ? 'Trocar foto' : 'Adicionar foto'}
                </span>
            </button>
            {value && !busy && (
                <button
                    type="button"
                    onClick={() => onChange(null)}
                    className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-white dark:bg-dark-surface border border-gray-200 dark:border-dark-border text-gray-500 hover:text-red-600 shadow-sm"
                    title="Remover foto"
                    aria-label="Remover foto"
                >
                    <Trash2 className="h-3.5 w-3.5" />
                </button>
            )}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={e => pick(e.target.files?.[0])} />
        </div>
    );
};
