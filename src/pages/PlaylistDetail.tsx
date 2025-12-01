import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Play, Trash2, Plus } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { useToast } from '../components/ui/Toast';
import { ConfirmModal } from '../components/ui/Modal';

export const PlaylistDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { playlists, fetchPlaylists, currentUser, removeFromPlaylist } = useStore();
    const { toast } = useToast();
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

    useEffect(() => {
        if (playlists.length === 0) {
            fetchPlaylists();
        }
    }, [fetchPlaylists, playlists.length]);

    const playlist = playlists.find(p => p.id === id);
    // Author is now populated in the playlist object from backend
    const author = playlist?.authorId ? { name: 'Usuário', avatar: undefined } : undefined; // Simplified, ideally we get author info from playlist

    if (!playlist) {
        return (
            <Layout>
                <div className="text-center py-12">
                    <h2 className="text-xl font-bold">Playlist não encontrada</h2>
                    <Button onClick={() => navigate('/playlists')} className="mt-4">Voltar</Button>
                </div>
            </Layout>
        );
    }

    const playlistCifras = playlist.musics || [];

    const isOwner = currentUser?.id === playlist.authorId;

    const handleRemoveTrack = (cifraId: string) => {
        if (id) {
            removeFromPlaylist(id, cifraId);
            toast('Música removida da playlist', 'success');
        }
    };

    return (
        <Layout>
            <div className="max-w-4xl mx-auto space-y-8">
                {/* Header */}
                <div className="flex flex-col md:flex-row gap-6 items-start">
                    <div className="w-full md:w-64 aspect-square bg-gray-100 dark:bg-gray-800 rounded-xl overflow-hidden flex-shrink-0">
                        {playlist.cover ? (
                            <img src={playlist.cover} alt={playlist.title} className="w-full h-full object-cover" />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary-100 to-secondary-100 dark:from-primary-900/20 dark:to-secondary-900/20">
                                <span className="text-6xl">🎵</span>
                            </div>
                        )}
                    </div>

                    <div className="flex-1 space-y-4">
                        <div>
                            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">{playlist.title}</h1>
                            <p className="text-gray-500 dark:text-gray-400 text-lg">{playlist.description}</p>
                        </div>

                        <div className="flex items-center gap-2">
                            <Avatar src={author?.avatar} size="sm" />
                            <span className="text-sm font-medium">Criado por {author?.name}</span>
                            <span className="text-gray-300 dark:text-gray-600">•</span>
                            <span className="text-sm text-gray-500">{playlist.musics?.length || 0} músicas</span>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <Link to={`/play/playlist/${playlist.id}`}>
                                <Button size="lg" leftIcon={<Play className="h-5 w-5" />}>
                                    Tocar tudo
                                </Button>
                            </Link>
                            {isOwner && (
                                <Link to="/cifras">
                                    <Button variant="secondary" size="lg" leftIcon={<Plus className="h-5 w-5" />}>
                                        Adicionar músicas
                                    </Button>
                                </Link>
                            )}
                        </div>
                    </div>
                </div>

                {/* Tracklist */}
                <div className="space-y-2">
                    {playlistCifras.length === 0 ? (
                        <div className="text-center py-12 bg-gray-50 dark:bg-white/5 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                            <p className="text-gray-500">Esta playlist está vazia.</p>
                            {isOwner && (
                                <Link to="/cifras" className="inline-block mt-2">
                                    <Button variant="ghost" size="sm">Explorar cifras</Button>
                                </Link>
                            )}
                        </div>
                    ) : (
                        playlistCifras.map((cifra, index) => (
                            <Card key={cifra.id} className="flex items-center p-4 gap-4 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors">
                                <span className="text-gray-400 font-mono w-6 text-center">{index + 1}</span>

                                <div className="flex-1 min-w-0">
                                    <Link to={`/cifras/${cifra.id}`} className="block group">
                                        <h3 className="font-semibold text-gray-900 dark:text-white truncate group-hover:text-primary-600 transition-colors">
                                            {cifra.title}
                                        </h3>
                                        <p className="text-sm text-gray-500 truncate">{cifra.artist}</p>
                                    </Link>
                                </div>

                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded text-gray-600 dark:text-gray-400">
                                        {cifra.originalKey}
                                    </span>

                                    {isOwner && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="text-gray-400 hover:text-red-500"
                                            onClick={() => setConfirmDeleteId(cifra.id)}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    )}
                                </div>
                            </Card>
                        ))
                    )}
                </div>

                <ConfirmModal
                    isOpen={!!confirmDeleteId}
                    onClose={() => setConfirmDeleteId(null)}
                    onConfirm={() => confirmDeleteId && handleRemoveTrack(confirmDeleteId)}
                    title="Remover música"
                    description="Tem certeza que deseja remover esta música da playlist?"
                    confirmText="Remover"
                />
            </div>
        </Layout>
    );
};
