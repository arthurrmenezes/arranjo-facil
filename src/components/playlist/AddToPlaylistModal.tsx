import { useState, useEffect } from 'react';
import { Plus, Check, Search } from 'lucide-react';
import { useStore } from '../../store/useStore';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useToast } from '../ui/Toast';

interface AddToPlaylistModalProps {
    isOpen: boolean;
    onClose: () => void;
    cifraId: string;
}

export const AddToPlaylistModal = ({ isOpen, onClose, cifraId }: AddToPlaylistModalProps) => {
    const { playlists, fetchPlaylists, addToPlaylist, createPlaylist, currentUser } = useStore();
    const { toast } = useToast();
    const [search, setSearch] = useState('');
    const [newPlaylistName, setNewPlaylistName] = useState('');
    const [isCreating, setIsCreating] = useState(false);

    useEffect(() => {
        if (isOpen) {
            fetchPlaylists({ filter: 'mine' });
        }
    }, [isOpen, fetchPlaylists]);

    const handleAddToPlaylist = async (playlistId: string) => {
        try {
            await addToPlaylist(playlistId, cifraId);
            toast('Cifra adicionada à playlist!', 'success');
        } catch {
            toast('Erro ao adicionar à playlist', 'error');
        }
    };

    const handleCreatePlaylist = async () => {
        if (!newPlaylistName.trim() || !currentUser) return;

        try {
            setIsCreating(true);
            // 1. Create Playlist
            const newPlaylist = {
                title: newPlaylistName,
                authorId: currentUser.id,
                visibility: 'public' as const,
                musics: [],
                likes: 0,
                favorites: 0
            };

            // We need to modify createPlaylist in store to return the created playlist
            // For now, we'll assume it refreshes the list or we can refactor store later.
            // Actually, let's just use the store action and then re-fetch or rely on store update.
            // Wait, the user wants it to automatically add the cifra.
            // So we need the ID of the new playlist.

            // NOTE: I need to update createPlaylist in store to return the playlist object, similar to addCifra.
            // I will assume I will do that next.

            // For now, let's assume createPlaylist returns the playlist
            // For now, let's assume createPlaylist returns the playlist
            const createdPlaylist = await createPlaylist(newPlaylist);

            if (createdPlaylist && createdPlaylist.id) {
                await addToPlaylist(createdPlaylist.id, cifraId);
                toast('Playlist criada e cifra adicionada!', 'success');
                setNewPlaylistName('');
                onClose();
            }

        } catch {
            toast('Erro ao criar playlist', 'error');
        } finally {
            setIsCreating(false);
        }
    };

    const filteredPlaylists = playlists.filter(p =>
        p.title.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Salvar em uma Playlist">
            <div className="space-y-4">
                {/* Search */}
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Buscar suas playlists..."
                        className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-primary-500"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>

                {/* Create New */}
                <div className="flex gap-2 items-end border-b border-gray-100 dark:border-dark-border pb-4">
                    <div className="flex-1">
                        <label className="text-xs font-medium text-gray-500 mb-1 block">Nova Playlist</label>
                        <Input
                            placeholder="Nome da playlist..."
                            value={newPlaylistName}
                            onChange={(e) => setNewPlaylistName(e.target.value)}
                        />
                    </div>
                    <Button
                        onClick={handleCreatePlaylist}
                        disabled={!newPlaylistName.trim() || isCreating}
                        isLoading={isCreating}
                    >
                        Criar
                    </Button>
                </div>

                {/* List */}
                <div className="space-y-2 max-h-60 overflow-y-auto">
                    {filteredPlaylists.length === 0 ? (
                        <p className="text-center text-gray-500 py-4">Nenhuma playlist encontrada.</p>
                    ) : (
                        filteredPlaylists.map(playlist => {
                            const isAdded = playlist.musicIds?.includes(cifraId) ?? playlist.musics?.some(m => m.id === cifraId);
                            return (
                                <div
                                    key={playlist.id}
                                    className="flex items-center justify-between gap-3 p-3 hover:bg-gray-50 dark:hover:bg-white/5 rounded-lg transition-colors border border-transparent hover:border-gray-100 dark:hover:border-gray-700"
                                >
                                    <div className="flex flex-col min-w-0">
                                        <span className="font-medium text-gray-900 dark:text-white break-words">{playlist.title}</span>
                                        <span className="text-xs text-gray-500">{playlist.musicsCount ?? playlist.musics?.length ?? 0} músicas</span>
                                    </div>

                                    {isAdded ? (
                                        <Button size="sm" variant="ghost" className="text-green-600 cursor-default hover:bg-transparent">
                                            <Check className="h-4 w-4 mr-1" />
                                            Adicionada
                                        </Button>
                                    ) : (
                                        <Button size="sm" variant="secondary" onClick={() => handleAddToPlaylist(playlist.id)}>
                                            <Plus className="h-4 w-4 mr-1" />
                                            Adicionar
                                        </Button>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </Modal>
    );
};
