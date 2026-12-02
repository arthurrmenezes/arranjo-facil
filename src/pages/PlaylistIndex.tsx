import { mediaUrl } from '../lib/media';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ListMusic, Music, Search, Loader2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardContent } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

export const PlaylistIndex = () => {
    const { fetchPlaylists, playlists: storePlaylists, createPlaylist, currentUser, isAuthenticated, isLoading } = useStore();
    const { toast } = useToast();
    const [search, setSearch] = useState('');
    const [sortBy, setSortBy] = useState('newest');
    const [filterBy, setFilterBy] = useState('library');
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
    const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
    const [newPlaylistVisibility, setNewPlaylistVisibility] = useState('public');
    // A lista do store pode ter vindo de outra página: só mostra depois da primeira busca daqui
    const [loaded, setLoaded] = useState(false);
    const playlists = loaded ? storePlaylists : [];

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchPlaylists({
                search: search.trim() || undefined,
                filter: filterBy,
                sort: sortBy,
                limit: 50
            }).then(() => setLoaded(true));
        }, search ? 300 : 0); // Espera parar de digitar; clique em filtro busca na hora

        return () => clearTimeout(timer);
    }, [fetchPlaylists, search, filterBy, sortBy]);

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
                visibility: newPlaylistVisibility as 'public' | 'private',
                favorites: 0,
            });

            toast('Playlist criada com sucesso!', 'success');
            setIsCreateModalOpen(false);
            setNewPlaylistTitle('');
            setNewPlaylistDesc('');
            setNewPlaylistVisibility('public');
        } catch {
            toast('Erro ao criar playlist', 'error');
        }
    };

    return (
        <Layout>
            <div className="space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Playlists</h1>
                        <p className="text-gray-500 dark:text-gray-400">Organize suas cifras em playlists</p>
                    </div>
                    {isAuthenticated && (
                        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setIsCreateModalOpen(true)}>
                            Nova Playlist
                        </Button>
                    )}
                </div>

                <div className="flex flex-col gap-6">
                    <div className="flex gap-4">
                        <div className="flex-1">
                            <Input
                                placeholder="Buscar playlists..."
                                leftIcon={<Search className="h-5 w-5 text-gray-400" />}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="h-12 text-lg shadow-sm"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="h-12 px-4 rounded-lg border border-gray-300 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border dark:text-white cursor-pointer"
                            >
                                <option value="newest">Mais recentes</option>
                                <option value="oldest">Mais antigas</option>
                                <option value="favorites">Mais Favoritadas</option>
                                <option value="a-z">A-Z</option>
                                <option value="z-a">Z-A</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-end">
                        {isAuthenticated && (
                            <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-lg shrink-0">
                                <button
                                    onClick={() => setFilterBy('library')}
                                    className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${filterBy === 'library'
                                        ? 'bg-white dark:bg-dark-surface text-gray-900 dark:text-white shadow-sm'
                                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                                        }`}
                                >
                                    Biblioteca
                                </button>
                                <button
                                    onClick={() => setFilterBy('mine')}
                                    className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${filterBy === 'mine'
                                        ? 'bg-white dark:bg-dark-surface text-gray-900 dark:text-white shadow-sm'
                                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                                        }`}
                                >
                                    Minhas
                                </button>
                                <button
                                    onClick={() => setFilterBy('favorites')}
                                    className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${filterBy === 'favorites'
                                        ? 'bg-white dark:bg-dark-surface text-gray-900 dark:text-white shadow-sm'
                                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                                        }`}
                                >
                                    Favoritas
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {!loaded || (isLoading && playlists.length === 0) ? (
                    <div className="flex justify-center py-12" role="status" aria-label="Carregando">
                        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                    </div>
                ) : playlists.length === 0 ? (
                    <div className="text-center py-12">
                        <div className="bg-gray-100 dark:bg-gray-800 rounded-full p-4 inline-flex mb-4">
                            <ListMusic className="h-8 w-8 text-gray-400" />
                        </div>
                        <h3 className="text-lg font-medium text-gray-900 dark:text-white">Nenhuma playlist encontrada</h3>
                        <p className="text-gray-500 dark:text-gray-400 mt-1">
                            Tente buscar por outro termo ou limpe os filtros.
                        </p>
                    </div>
                ) : (
                    <div className={`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
                        {playlists.map((playlist) => (
                            <Link key={playlist.id} to={`/playlists/${playlist.id}`}>
                                <Card hoverable className="h-full flex flex-col group">
                                    <div className="h-32 bg-gray-100 dark:bg-gray-800 relative overflow-hidden">
                                        {playlist.cover ? (
                                            <img
                                                src={mediaUrl(playlist.cover)}
                                                alt={playlist.title}
                                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-gray-300 dark:text-gray-700">
                                                <ListMusic className="h-8 w-8" />
                                            </div>
                                        )}
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                                            <span className="text-white text-xs font-medium flex items-center gap-1.5">
                                                <Music className="h-3 w-3" /> {playlist.musicsCount ?? playlist.musics?.length ?? 0} músicas
                                            </span>
                                        </div>
                                    </div>
                                    <CardContent className="flex-1 p-3">
                                        <h3 className="font-semibold text-base text-gray-900 dark:text-white mb-0.5 truncate">
                                            {playlist.title}
                                        </h3>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">
                                            {playlist.description || 'Sem descrição'}
                                        </p>
                                    </CardContent>
                                </Card>
                            </Link>
                        ))}
                    </div>
                )}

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

                        <div className="space-y-1">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                                Visibilidade
                            </label>
                            <div className="flex gap-4">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        name="visibility"
                                        value="public"
                                        checked={newPlaylistVisibility === 'public'}
                                        onChange={(e) => setNewPlaylistVisibility(e.target.value)}
                                        className="text-primary-600 focus:ring-primary-500"
                                    />
                                    <span className="text-gray-700 dark:text-gray-300">Pública</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        name="visibility"
                                        value="private"
                                        checked={newPlaylistVisibility === 'private'}
                                        onChange={(e) => setNewPlaylistVisibility(e.target.value)}
                                        className="text-primary-600 focus:ring-primary-500"
                                    />
                                    <span className="text-gray-700 dark:text-gray-300">Privada</span>
                                </label>
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {newPlaylistVisibility === 'public'
                                    ? 'Todo mundo pode ver essa playlist.'
                                    : 'Somente você pode ver essa playlist.'}
                            </p>
                        </div>
                    </div>
                </Modal>
            </div>
        </Layout>
    );
};
