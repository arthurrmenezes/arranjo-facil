import { profilePath } from '../lib/media';
import { useState, useEffect } from 'react';
import { useEscape } from '../lib/useEscape';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Heart, Share2, Edit, Play, ListMusic, Lock, MicVocal, Download, Gauge } from 'lucide-react';
import { ReportButton } from '../components/moderation/ReportButton';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { CifraRenderer } from '../components/cifra/CifraRenderer';
import { useToast } from '../components/ui/Toast';
import { AddToPlaylistModal } from '../components/playlist/AddToPlaylistModal';
import { KeyControls } from '../components/cifra/KeyControls';
import { ReferenceLink } from '../components/cifra/ReferenceLink';
import { useKeyState } from '../lib/useKeyState';
import { usePageTitle } from '../lib/usePageTitle';
import { downloadText, exportFileName, toChordPro, toPlainText } from '../lib/chordpro';
import type { Cifra } from '../types';


export const CifraView = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { cifras, fetchCifra, error, isLoading } = useStore();
    const cifra = cifras.find(c => c.id === id);
    usePageTitle(cifra ? `${cifra.title} – ${cifra.artist}` : null);

    useEffect(() => {
        if (id) {
            fetchCifra(id);
        }
    }, [fetchCifra, id]);

    if (error === 'forbidden') {
        return (
            <Layout>
                <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
                    <div className="bg-gray-100 dark:bg-white/5 p-4 rounded-full mb-4">
                        <Lock className="h-8 w-8 text-gray-500 dark:text-gray-400" />
                    </div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Cifra Privada</h1>
                    <p className="text-gray-500 dark:text-gray-400 max-w-md">
                        Esta cifra é privada e só pode ser visualizada pelo seu autor.
                    </p>
                    <Button variant="secondary" className="mt-6" onClick={() => navigate('/cifras')}>
                        Voltar para Cifras
                    </Button>
                </div>
            </Layout>
        );
    }

    // A lista traz a cifra sem o texto; mostra carregando até a versão completa chegar
    if (cifra && cifra.content == null && isLoading) {
        return (
            <Layout>
                <div className="flex justify-center py-24">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
                </div>
            </Layout>
        );
    }

    if (!cifra) {
        if (isLoading) {
            return (
                <Layout>
                    <div className="flex justify-center py-24">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
                    </div>
                </Layout>
            );
        }
        return (
            <Layout>
                <div className="text-center py-12">
                    <h2 className="text-xl font-bold">Cifra não encontrada</h2>
                    <Button onClick={() => navigate('/cifras')} className="mt-4">Voltar</Button>
                </div>
            </Layout>
        );
    }

    return <CifraDetail key={cifra.id} cifra={cifra} />;
};

/** A cifra carregada. Montada de novo a cada cifra (key), então tom e capo recomeçam. */
const CifraDetail = ({ cifra }: { cifra: Cifra }) => {
    const { users, currentUser, toggleFavoriteCifra } = useStore();
    const { toast } = useToast();
    const author = cifra.author || users.find(u => u.id === cifra.authorId);
    const keyState = useKeyState(cifra);
    const [fontSize, setFontSize] = useState(16);
    const [singer, setSinger] = useState(false);
    const [showPlaylistModal, setShowPlaylistModal] = useState(false);
    const [showExport, setShowExport] = useState(false);
    useEscape(showExport, () => setShowExport(false));

    const isOwner = currentUser?.id === cifra.authorId;

    const exportAs = (format: 'cho' | 'txt') => {
        const data = { ...cifra, content: cifra.content ?? '' };
        if (format === 'cho') downloadText(exportFileName(data, 'cho'), toChordPro(data));
        else downloadText(exportFileName(data, 'txt'), toPlainText(data));
        setShowExport(false);
    };

    const handleShare = () => {
        navigator.clipboard.writeText(window.location.href);
        toast('Link copiado para a área de transferência!', 'success');
    };

    const isFavorited = currentUser?.favorites?.includes(cifra.id);

    return (
        <Layout>
            <div className="max-w-4xl mx-auto space-y-6">
                {cifra.isHidden && (
                    <div className="p-4 rounded-lg bg-yellow-50 border border-yellow-200 text-yellow-900 text-sm dark:bg-yellow-900/20 dark:border-yellow-800 dark:text-yellow-200">
                        <strong>Esta cifra está oculta para o público pela moderação.</strong>
                        {cifra.hiddenReason && <> Motivo: {cifra.hiddenReason}.</>}{' '}
                        Veja as <Link to="/politicas/diretrizes" className="underline">Diretrizes da Comunidade</Link>.
                    </div>
                )}
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between gap-4 border-b border-gray-100 dark:border-dark-border pb-4">
                    <div className="flex-1">
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-1">{cifra.title}</h1>
                        <p className="text-xl text-primary-600 font-medium mb-3">{cifra.artist}</p>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500">
                            <div className="flex items-center gap-2">
                                <Avatar src={author?.avatar} size="sm" />
                                <span>
                                    Enviado por{' '}
                                    <Link
                                        to={profilePath(author, cifra.authorId)}
                                        className="font-medium text-gray-900 dark:text-gray-300 hover:underline hover:text-primary-600 dark:hover:text-primary-400"
                                    >
                                        {author?.name || 'Desconhecido'}
                                    </Link>
                                </span>
                            </div>
                            <span>•</span>
                            <span>Tom: <strong className="text-gray-900 dark:text-gray-300">{keyState.soundingKey}</strong></span>
                            {(cifra.capo ?? 0) > 0 && (
                                <>
                                    <span>•</span>
                                    <span>Capotraste na <strong className="text-gray-900 dark:text-gray-300">{cifra.capo}ª casa</strong></span>
                                </>
                            )}
                            <span>•</span>
                            <span>Afinação: <strong className="text-gray-900 dark:text-gray-300">{cifra.tuning || 'E A D G B E'}</strong></span>

                            {cifra.bpm ? (
                                <>
                                    <span>•</span>
                                    <span className="inline-flex items-center gap-1"><Gauge className="h-3.5 w-3.5" /> <strong className="text-gray-900 dark:text-gray-300">{cifra.bpm}</strong> BPM</span>
                                </>
                            ) : null}

                            <div className="w-full h-1" />
                            <span>{cifra.views || 0} visualizações</span>
                            {cifra.referenceUrl && <><span>•</span><ReferenceLink url={cifra.referenceUrl} /></>}
                        </div>
                    </div>

                    <div className="flex flex-col items-end gap-3">
                        <div className="flex flex-wrap gap-2 justify-end">
                            <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<Heart className={isFavorited ? "fill-red-500 text-red-500" : ""} />}
                                onClick={() => toggleFavoriteCifra(cifra.id)}
                            >
                                {cifra.favorites}
                            </Button>
                            <Button variant="secondary" size="sm" leftIcon={<Share2 className="h-4 w-4" />} onClick={handleShare}>
                                Compartilhar
                            </Button>
                            <Button variant="secondary" size="sm" leftIcon={<ListMusic className="h-4 w-4" />} onClick={() => setShowPlaylistModal(true)}>
                                Salvar em Playlist
                            </Button>
                        </div>
                        <div className="flex flex-wrap gap-2 justify-end">
                            {!isOwner && <ReportButton targetType="music" targetId={cifra.id} />}
                            <div className="relative">
                                <Button variant="secondary" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={() => setShowExport(o => !o)} aria-expanded={showExport}>
                                    Baixar
                                </Button>
                                {showExport && (
                                    <>
                                        <div className="fixed inset-0 z-10" onClick={() => setShowExport(false)} />
                                        <div className="absolute right-0 top-full mt-2 z-20 w-64 p-1 bg-white dark:bg-dark-surface rounded-xl shadow-xl border border-gray-100 dark:border-dark-border">
                                            <button type="button" onClick={() => exportAs('cho')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5">
                                                <span className="block text-sm font-medium text-gray-900 dark:text-white">ChordPro (.cho)</span>
                                                <span className="block text-xs text-gray-500">Abre no OnSong, SongBook, WorshipTools…</span>
                                            </button>
                                            <button type="button" onClick={() => exportAs('txt')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5">
                                                <span className="block text-sm font-medium text-gray-900 dark:text-white">Texto (.txt)</span>
                                                <span className="block text-xs text-gray-500">Como aparece aqui, com tom e capo no topo</span>
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                            {isOwner && (
                                <Link to={`/cifras/${cifra.id}/edit`}>
                                    <Button variant="secondary" size="sm" leftIcon={<Edit className="h-4 w-4" />}>
                                        Editar
                                    </Button>
                                </Link>
                            )}
                            <Link to={`/play/${cifra.id}`}>
                                <Button size="sm" leftIcon={<Play className="h-4 w-4" />}>
                                    Tocar
                                </Button>
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Controls */}
                <div className="bg-gray-50 dark:bg-white/5 p-4 rounded-xl flex flex-wrap gap-6 items-center justify-between sticky top-20 z-10 backdrop-blur-sm bg-opacity-90 border border-gray-100 dark:border-dark-border shadow-sm">
                    <div className="flex flex-wrap items-center gap-3">
                        {!singer && <KeyControls originalKey={cifra.originalKey} keyState={keyState} />}
                        <button
                            type="button"
                            onClick={() => setSinger(v => !v)}
                            aria-pressed={singer}
                            title="Modo cantor: esconde os acordes"
                            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium border transition-colors ${singer
                                ? 'bg-primary-600 border-primary-600 text-white'
                                : 'bg-white dark:bg-dark-surface border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-white/5'}`}
                        >
                            <MicVocal className="h-4 w-4" /> Só letra
                        </button>
                    </div>

                    <div className="flex items-center gap-4">
                        <span className="text-sm font-medium text-gray-500 uppercase tracking-wider">Texto</span>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setFontSize(s => Math.max(12, s - 2))}
                                className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm font-bold"
                            >
                                A-
                            </button>
                            <button
                                onClick={() => setFontSize(s => Math.min(32, s + 2))}
                                className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-lg font-bold"
                            >
                                A+
                            </button>
                        </div>
                    </div>
                </div>

                {/* Content */}
                <div className="bg-white dark:bg-dark-surface p-6 rounded-xl shadow-sm border border-gray-100 dark:border-dark-border min-h-[500px]">
                    <CifraRenderer
                        content={cifra.content}
                        transpose={keyState.chordShift}
                        flats={keyState.flats}
                        fontSize={fontSize}
                        showChords={!singer}
                    />
                </div>

                {/* Tags */}
                <div className="flex gap-2">
                    {cifra.tags.map(tag => (
                        <Badge key={tag} variant="outline">#{tag}</Badge>
                    ))}
                </div>
            </div>


            <AddToPlaylistModal
                isOpen={showPlaylistModal}
                onClose={() => setShowPlaylistModal(false)}
                cifraId={cifra.id}
            />
        </Layout >
    );
};
