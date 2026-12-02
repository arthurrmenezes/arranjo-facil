import { ExternalLink, Music2, Youtube } from 'lucide-react';

/** Nome do serviço pelo endereço, para o botão dizer "YouTube" ou "Spotify" em vez de um link cru. */
export function referenceService(url: string): string {
    try {
        const host = new URL(url).hostname.replace(/^www\.|^m\.|^music\./, '');
        if (host === 'youtu.be' || host.endsWith('youtube.com')) return 'YouTube';
        if (host.endsWith('spotify.com')) return 'Spotify';
        if (host.endsWith('deezer.com')) return 'Deezer';
        if (host.endsWith('apple.com')) return 'Apple Music';
        if (host.endsWith('soundcloud.com')) return 'SoundCloud';
        return host;
    } catch {
        return 'Referência';
    }
}

/** Só links http(s): um "javascript:" salvo por engano não vira link clicável. */
export const isSafeUrl = (url?: string | null): url is string => !!url && /^https?:\/\//i.test(url.trim());

export const ReferenceLink = ({ url, className }: { url?: string | null; className?: string }) => {
    if (!isSafeUrl(url)) return null;
    const service = referenceService(url);
    const Icon = service === 'YouTube' ? Youtube : service === 'Spotify' || service === 'Deezer' || service === 'Apple Music' ? Music2 : ExternalLink;
    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={className ?? 'inline-flex items-center gap-1.5 text-sm font-medium text-primary-600 dark:text-primary-400 hover:underline'}
            title="Abre em outra aba"
        >
            <Icon className="h-4 w-4" />
            Ouvir no {service}
        </a>
    );
};
