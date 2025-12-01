import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ListMusic, Music } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardContent } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

export const PlaylistIndex = () => {
    const { fetchPlaylists, playlists, createPlaylist, currentUser, isAuthenticated } = useStore();
    const { toast } = useToast();
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
    const [newPlaylistDesc, setNewPlaylistDesc] = useState('');

    useEffect(() => {
        fetchPlaylists();
    }, [fetchPlaylists]);

    const handleCreatePlaylist = async () => {
        if (!newPlaylistTitle.trim()) return;

        if (!currentUser) {
            toast('Você precisa estar logado para criar playlists', 'error');
            return;
        }

        try {
            await createPlaylist({
                title: newPlaylistTitle,
                description: newPlaylistDesc,
                authorId: currentUser.id,
                musics: [],
                visibility: 'public',
            });

            toast('Playlist criada com sucesso!', 'success');
            setIsCreateModalOpen(false);
            setNewPlaylistTitle('');
            setNewPlaylistDesc('');
        } catch (error) {
            toast('Erro ao criar playlist', 'error');
        }
    };

    return (
        <Layout>
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Playlists</h1>
                        <p className="text-gray-500 dark:text-gray-400">Organize seus repertórios</p>
                    </div>
                    {isAuthenticated && (
                        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setIsCreateModalOpen(true)}>
                            Nova Playlist
                        </Button>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {playlists.map((playlist) => (
                        <Link key={playlist.id} to={`/playlists/${playlist.id}`}>
                            <Card hoverable className="h-full flex flex-col group">
                                <div className="aspect-video bg-gray-100 dark:bg-gray-800 relative overflow-hidden">
                                    {playlist.cover ? (
                                        <img
                                            src={playlist.cover}
                                            alt={playlist.title}
                                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-gray-300 dark:text-gray-700">
                                            <ListMusic className="h-12 w-12" />
                                        </div>
                                    )}
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-4">
                                        <span className="text-white font-medium flex items-center gap-2">
                                            <Music className="h-4 w-4" /> {playlist.musics?.length || 0} músicas
                                        </span>
                                    </div>
                                </div>
                                <CardContent className="flex-1">
                                    <h3 className="font-semibold text-lg text-gray-900 dark:text-white mb-1">
                                        {playlist.title}
                                    </h3>
                                    <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-2">
                                        {playlist.description || 'Sem descrição'}
                                    </p>
                                </CardContent>
                            </Card>
                        </Link>
                    ))}
                </div>

                <Modal
                    isOpen={isCreateModalOpen}
                    onClose={() => setIsCreateModalOpen(false)}
                    title="Nova Playlist"
                    footer={
                        <>
                            <Button variant="ghost" onClick={() => setIsCreateModalOpen(false)}>Cancelar</Button>
                            <Button onClick={handleCreatePlaylist}>Criar</Button>
                        </>
                    }
                >
                    <div className="space-y-4">
                        <Input
                            label="Nome da Playlist"
                            value={newPlaylistTitle}
                            onChange={(e) => setNewPlaylistTitle(e.target.value)}
                            placeholder="Ex: Repertório Barzinho"
                        />
                        <div className="space-y-1">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                                Descrição (opcional)
                            </label>
                            <textarea
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border dark:text-white resize-none h-24"
                                value={newPlaylistDesc}
                                onChange={(e) => setNewPlaylistDesc(e.target.value)}
                                placeholder="Sobre o que é essa playlist?"
                            />
                        </div>
                    </div>
                </Modal>
            </div>
        </Layout>
    );
};
