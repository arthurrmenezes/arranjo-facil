import { profilePath } from '../lib/media';
import { useState, useEffect } from 'react';
import { useEscape } from '../lib/useEscape';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Heart, Share2, Edit, Play, ListMusic, Lock } from 'lucide-react';
import { ReportButton } from '../components/moderation/ReportButton';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { CifraRenderer } from '../components/cifra/CifraRenderer';
import { useToast } from '../components/ui/Toast';
import { transposeKey, flatsFor, getSemitoneDifference } from '../lib/musicUtils';
import { keysFor } from '../lib/constants';
import { AddToPlaylistModal } from '../components/playlist/AddToPlaylistModal';


export const CifraView = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { cifras, users, currentUser, toggleFavoriteCifra, fetchCifra, error, isLoading } = useStore();
    const { toast } = useToast();

    const [transpose, setTranspose] = useState(0);
    const [fontSize, setFontSize] = useState(16);
    const [showKeySelector, setShowKeySelector] = useState(false);
    useEscape(showKeySelector, () => setShowKeySelector(false));
    const [showPlaylistModal, setShowPlaylistModal] = useState(false);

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

    const cifra = cifras.find(c => c.id === id);
    const author = cifra?.author || users.find(u => u.id === cifra?.authorId);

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

    const isOwner = currentUser?.id === cifra.authorId;

    const handleKeySelect = (targetKey: string) => {
        const diff = getSemitoneDifference(cifra.originalKey, targetKey);
        setTranspose(diff);
        setShowKeySelector(false);
    };

    const currentKey = transposeKey(cifra.originalKey, transpose);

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
                            <span>Tom: <strong className="text-gray-900 dark:text-gray-300">{cifra.originalKey}</strong></span>
                            <span>•</span>
                            <span>Afinação: <strong className="text-gray-900 dark:text-gray-300">{cifra.tuning || 'E A D G B E'}</strong></span>

                            <div className="w-full h-1" />
                            <span>{cifra.views || 0} visualizações</span>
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
                    <div className="flex items-center gap-4">
                        <span className="text-sm font-medium text-gray-500 uppercase tracking-wider">Tom</span>
                        <div className="relative">
                            <button
                                onClick={() => setShowKeySelector(!showKeySelector)}
                                className="flex items-center gap-2 bg-white dark:bg-dark-surface rounded-lg px-3 py-1.5 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                            >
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
                        transpose={transpose}
                        flats={flatsFor(cifra.originalKey, transpose)}
                        fontSize={fontSize}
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
