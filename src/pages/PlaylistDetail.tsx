import { mediaUrl, profilePath } from '../lib/media';
import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Play, Trash2, Plus, Edit2, Heart, Search, Share2, ChevronUp, ChevronDown, Printer, MessageCircle, WifiOff } from 'lucide-react';
import { hasOfflinePlaylist } from '../lib/offline';
import { keysFor } from '../lib/constants';
import { ImageUpload } from '../components/ui/ImageUpload';
import { ReportButton } from '../components/moderation/ReportButton';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { useToast } from '../components/ui/Toast';
import { ConfirmModal, Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import api from '../services/api';
import type { Cifra } from '../types';
import { usePageTitle } from '../lib/usePageTitle';

export const PlaylistDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { playlists, fetchPlaylist, currentUser, removeFromPlaylist, updatePlaylist, toggleFavoritePlaylist, addToPlaylist, reorderPlaylist, setTrackKey } = useStore();
    const { toast } = useToast();
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

    // Edit State
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editTitle, setEditTitle] = useState('');
    const [editDesc, setEditDesc] = useState('');
    const [editVisibility, setEditVisibility] = useState('public');

    // Add Music State
    const [isAddMusicModalOpen, setIsAddMusicModalOpen] = useState(false);
    const [libraryMusics, setLibraryMusics] = useState<Cifra[]>([]);
    const [isLoadingLibrary, setIsLoadingLibrary] = useState(false);
    const [librarySearch, setLibrarySearch] = useState('');

    useEffect(() => {
        if (id) {
            fetchPlaylist(id);
        }
    }, [id, fetchPlaylist]);

    const playlist = playlists.find(p => p.id === id);
    usePageTitle(playlist?.title);

    useEffect(() => {
        if (playlist) {
            setEditTitle(playlist.title);
            setEditDesc(playlist.description || '');
            setEditVisibility(playlist.visibility);
        }
    }, [playlist]);

    // Fetch library when modal opens
    useEffect(() => {
        if (isAddMusicModalOpen && currentUser) {
            const fetchLibrary = async () => {
                setIsLoadingLibrary(true);
                try {
                    const response = await api.get('/musics', {
                        params: {
                            filter: 'library',
                            limit: 100, // Fetch a good amount
                            sort: 'recent'
                        }
                    });
                    setLibraryMusics(response.data);
                } catch (error) {
                    console.error('Error fetching library:', error);
                    toast('Erro ao carregar suas músicas', 'error');
                } finally {
                    setIsLoadingLibrary(false);
                }
            };
            fetchLibrary();
        }
    }, [isAddMusicModalOpen, currentUser, toast]);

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
    const author = playlist.author;
    const isFavorited = currentUser && playlist.favoritedBy?.some(u => u.id === currentUser.id);

    const handleRemoveTrack = (cifraId: string) => {
        if (id) {
            removeFromPlaylist(id, cifraId);
            toast('Música removida da playlist', 'success');
        }
    };

    const handleMove = async (index: number, delta: number) => {
        if (!id) return;
        const ids = playlistCifras.map(c => c.id);
        const target = index + delta;
        if (target < 0 || target >= ids.length) return;
        [ids[index], ids[target]] = [ids[target], ids[index]];
        try {
            await reorderPlaylist(id, ids);
        } catch {
            toast('Erro ao reordenar', 'error');
        }
    };

    const handleSetKey = async (musicId: string, key: string | null) => {
        if (!id) return;
        try {
            await setTrackKey(id, musicId, key);
            toast(key ? `Tom definido para ${key}` : 'Voltou ao tom original', 'success');
        } catch {
            toast('Erro ao alterar o tom', 'error');
        }
    };

    const handleCoverChange = async (url: string | null) => {
        if (!id || !playlist) return;
        try {
            await updatePlaylist(id, { title: playlist.title, description: playlist.description, visibility: playlist.visibility, cover: url ?? '' });
            toast(url ? 'Capa atualizada!' : 'Capa removida', 'success');
        } catch {
            toast('Erro ao salvar a capa', 'error');
        }
    };

    const handleUpdatePlaylist = async () => {
        if (!editTitle.trim() || !id) return;

        try {
            await updatePlaylist(id, {
                title: editTitle,
                description: editDesc,
                visibility: editVisibility as 'public' | 'private'
            });
            toast('Playlist atualizada com sucesso!', 'success');
            setIsEditModalOpen(false);
        } catch {
            toast('Erro ao atualizar playlist', 'error');
        }
    };

    const handleDeletePlaylist = async () => {
        if (!id) return;
        try {
            await useStore.getState().deletePlaylist(id);
            toast('Playlist excluída com sucesso', 'success');
            navigate('/playlists');
        } catch {
            toast('Erro ao excluir playlist', 'error');
        }
    };

    const handleToggleFavorite = async () => {
        if (!currentUser) {
            toast('Faça login para curtir playlists', 'error');
            return;
        }
        if (id) {
            await toggleFavoritePlaylist(id);
        }
    };

    const handleAddToPlaylist = async (cifraId: string) => {
        if (!id) return;
        try {
            await addToPlaylist(id, cifraId);
            toast('Música adicionada!', 'success');
        } catch {
            toast('Erro ao adicionar música', 'error');
        }
    };

    const handleShare = async () => {
        const url = window.location.href;
        // Celular: abre o menu de compartilhar do sistema. Computador: copia o link.
        if (typeof navigator.share === 'function' && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
            try { await navigator.share({ title: playlist.title, text: `Repertório "${playlist.title}" no Arranjo Fácil`, url }); return; }
            catch (e) { if ((e as DOMException)?.name === 'AbortError') return; }
        }
        try {
            await navigator.clipboard.writeText(url);
            toast('Link copiado para a área de transferência!', 'success');
        } catch {
            toast('Não foi possível copiar o link', 'error');
        }
    };

    // O WhatsApp monta a prévia (título, descrição e capa) a partir do link
    const handleWhatsApp = () => {
        const text = `🎵 ${playlist.title}
${window.location.href}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    };

    const availableOffline = hasOfflinePlaylist(playlist.id);

    const filteredLibrary = libraryMusics.filter(m =>
        m.title.toLowerCase().includes(librarySearch.toLowerCase()) ||
        m.artist.toLowerCase().includes(librarySearch.toLowerCase())
    );

    return (
        <Layout>
            <div className="max-w-4xl mx-auto space-y-8">
                {/* Header */}
                <div className="flex flex-col md:flex-row gap-6 items-start">
                    {isOwner ? (
                        <ImageUpload
                            kind="cover"
                            value={playlist.cover}
                            onChange={handleCoverChange}
                            placeholder={<span className="text-6xl">🎵</span>}
                            className="w-full md:w-64 aspect-square flex-shrink-0"
                        />
                    ) : (
                    <div className="w-full md:w-64 aspect-square bg-gray-100 dark:bg-gray-800 rounded-xl overflow-hidden flex-shrink-0">
                        {playlist.cover ? (
                            <img src={mediaUrl(playlist.cover)} alt={playlist.title} className="w-full h-full object-cover" />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary-100 to-secondary-100 dark:from-primary-900/20 dark:to-secondary-900/20">
                                <span className="text-6xl">🎵</span>
                            </div>
                        )}
                    </div>
                    )}

                    <div className="flex-1 space-y-4">
                        <div>
                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">{playlist.title}</h1>
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        leftIcon={<Heart className={isFavorited ? "fill-red-500 text-red-500" : ""} />}
                                        onClick={handleToggleFavorite}
                                    >
                                        {playlist.favorites}
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        leftIcon={<Share2 className="h-4 w-4" />}
                                        onClick={handleShare}
                                    >
                                        Compartilhar
                                    </Button>
                                    {playlist.visibility === 'public' && (
                                        <Button variant="secondary" size="sm" leftIcon={<MessageCircle className="h-4 w-4" />} onClick={handleWhatsApp}>
                                            WhatsApp
                                        </Button>
                                    )}
                                    <Link to={`/playlists/${playlist.id}/print`}>
                                        <Button variant="secondary" size="sm" leftIcon={<Printer className="h-4 w-4" />}>
                                            Imprimir / PDF
                                        </Button>
                                    </Link>
                                    {!isOwner && <ReportButton targetType="playlist" targetId={playlist.id} />}
                                    {isOwner && (
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            leftIcon={<Edit2 className="h-4 w-4" />}
                                            onClick={() => setIsEditModalOpen(true)}
                                        >
                                            Editar
                                        </Button>
                                    )}
                                </div>
                            </div>
                            <p className="text-gray-500 dark:text-gray-400 text-lg">{playlist.description}</p>
                            {availableOffline && (
                                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-primary-700 dark:text-primary-300">
                                    <WifiOff className="h-3.5 w-3.5" /> Disponível offline neste aparelho
                                </p>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-2">
                                <Avatar src={author?.avatar} size="sm" />
                                <span className="text-sm font-medium">
                                    Criado por{' '}
                                    <Link
                                        to={profilePath(author, playlist.authorId)}
                                        className="hover:underline hover:text-primary-600 transition-colors"
                                    >
                                        {author?.name || 'Usuário'}
                                    </Link>
                                </span>
                            </div>
                            <span className="text-gray-300 dark:text-gray-600">•</span>
                            <span className="text-sm text-gray-500">{playlist.musicsCount ?? playlist.musics?.length ?? 0} músicas</span>
                            {playlist.visibility === 'private' && (
                                <>
                                    <span className="text-gray-300 dark:text-gray-600">•</span>
                                    <span className="text-xs font-medium bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded text-gray-600 dark:text-gray-400">
                                        Privada
                                    </span>
                                </>
                            )}
                        </div>

                        <div className="flex gap-3 pt-2">
                            <Link to={`/play/playlist/${playlist.id}`}>
                                <Button size="lg" leftIcon={<Play className="h-5 w-5" />}>
                                    Tocar tudo
                                </Button>
                            </Link>
                            {isOwner && (
                                <Button
                                    variant="secondary"
                                    size="lg"
                                    leftIcon={<Plus className="h-5 w-5" />}
                                    onClick={() => setIsAddMusicModalOpen(true)}
                                >
                                    Adicionar músicas
                                </Button>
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
                                <Button variant="ghost" size="sm" onClick={() => setIsAddMusicModalOpen(true)} className="mt-2">
                                    Adicionar músicas
                                </Button>
                            )}
                        </div>
                    ) : (
                        playlistCifras.map((cifra, index) => (
                            <Card key={cifra.id} className="flex items-center p-4 gap-3 sm:gap-4 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors">
                                {isOwner ? (
                                    <div className="flex flex-col items-center -my-2">
                                        <button
                                            className="p-0.5 text-gray-400 hover:text-primary-600 disabled:opacity-20"
                                            disabled={index === 0}
                                            onClick={() => handleMove(index, -1)}
                                            aria-label="Mover para cima"
                                        >
                                            <ChevronUp className="h-4 w-4" />
                                        </button>
                                        <span className="text-gray-400 font-mono text-sm w-6 text-center">{index + 1}</span>
                                        <button
                                            className="p-0.5 text-gray-400 hover:text-primary-600 disabled:opacity-20"
                                            disabled={index === playlistCifras.length - 1}
                                            onClick={() => handleMove(index, 1)}
                                            aria-label="Mover para baixo"
                                        >
                                            <ChevronDown className="h-4 w-4" />
                                        </button>
                                    </div>
                                ) : (
                                    <span className="text-gray-400 font-mono w-6 text-center">{index + 1}</span>
                                )}

                                <div className="flex-1 min-w-0">
                                    <Link to={`/cifras/${cifra.id}`} className="block group">
                                        <h3 className="font-semibold text-gray-900 dark:text-white truncate group-hover:text-primary-600 transition-colors">
                                            {cifra.title}
                                        </h3>
                                        <p className="text-sm text-gray-500 truncate">{cifra.artist}</p>
                                    </Link>
                                </div>

                                <div className="flex items-center gap-4">
                                    {isOwner ? (
                                        <label className="flex items-center gap-1 text-xs font-bold bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded text-gray-600 dark:text-gray-400" title="Tom para tocar nesta playlist">
                                            Tom:
                                            <select
                                                className="bg-transparent font-bold focus:outline-none cursor-pointer"
                                                value={cifra.playlistKey ?? ''}
                                                onChange={(e) => handleSetKey(cifra.id, e.target.value || null)}
                                            >
                                                <option value="">{cifra.originalKey} (original)</option>
                                                {[...new Set([...(cifra.playlistKey ? [cifra.playlistKey] : []), ...keysFor(cifra.originalKey)])].filter(k => k !== cifra.originalKey).map(k => <option key={k} value={k}>{k}</option>)}
                                            </select>
                                        </label>
                                    ) : (
                                        <span className="text-xs font-bold bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded text-gray-600 dark:text-gray-400">
                                            Tom: {cifra.playlistKey || cifra.originalKey}
                                        </span>
                                    )}

                                    {isOwner && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="text-gray-400 hover:text-red-500"
                                            onClick={() => setConfirmDeleteId(cifra.id)}
                                        >
                                            <Trash2 className="h-6 w-6" />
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

                {/* Edit Modal */}
                <Modal
                    isOpen={isEditModalOpen}
                    onClose={() => setIsEditModalOpen(false)}
                    title="Editar Playlist"
                    footer={
                        <div className="flex justify-between w-full">
                            <Button
                                variant="ghost"
                                className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                onClick={() => {
                                    if (window.confirm('Tem certeza que deseja excluir esta playlist? Esta ação não pode ser desfeita.')) {
                                        handleDeletePlaylist();
                                    }
                                }}
                            >
                                Excluir Playlist
                            </Button>
                            <div className="flex flex-wrap gap-2">
                                <Button variant="ghost" onClick={() => setIsEditModalOpen(false)}>Cancelar</Button>
                                <Button onClick={handleUpdatePlaylist}>Salvar</Button>
                            </div>
                        </div>
                    }
                >
                    <div className="space-y-4">
                        <Input
                            label="Nome da Playlist"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="Ex: Repertório Barzinho"
                        />
                        <div className="space-y-1">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                                Descrição (opcional)
                            </label>
                            <textarea
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border dark:text-white resize-none h-24"
                                value={editDesc}
                                onChange={(e) => setEditDesc(e.target.value)}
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
                                        name="editVisibility"
                                        value="public"
                                        checked={editVisibility === 'public'}
                                        onChange={(e) => setEditVisibility(e.target.value)}
                                        className="text-primary-600 focus:ring-primary-500"
                                    />
                                    <span className="text-gray-700 dark:text-gray-300">Pública</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        name="editVisibility"
                                        value="private"
                                        checked={editVisibility === 'private'}
                                        onChange={(e) => setEditVisibility(e.target.value)}
                                        className="text-primary-600 focus:ring-primary-500"
                                    />
                                    <span className="text-gray-700 dark:text-gray-300">Privada</span>
                                </label>
                            </div>
                        </div>
                    </div>
                </Modal>

                {/* Add Music Modal */}
                <Modal
                    isOpen={isAddMusicModalOpen}
                    onClose={() => setIsAddMusicModalOpen(false)}
                    title="Adicionar Músicas"
                >
                    <div className="space-y-4 h-[60vh] flex flex-col">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Buscar na sua biblioteca..."
                                className="w-full pl-9 pr-4 py-2 bg-gray-100 dark:bg-gray-800 border-none rounded-lg focus:ring-2 focus:ring-primary-500"
                                value={librarySearch}
                                onChange={(e) => setLibrarySearch(e.target.value)}
                            />
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-2 pr-2">
                            {isLoadingLibrary ? (
                                <div className="text-center py-8 text-gray-500">Carregando...</div>
                            ) : filteredLibrary.length === 0 ? (
                                <div className="text-center py-8 text-gray-500">Nenhuma música encontrada.</div>
                            ) : (
                                filteredLibrary.map(music => {
                                    const isAlreadyInPlaylist = playlistCifras.some(m => m.id === music.id);
                                    return (
                                        <div key={music.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-white/5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 transition-colors">
                                            <div className="min-w-0">
                                                <h4 className="font-medium text-gray-900 dark:text-white truncate">{music.title}</h4>
                                                <p className="text-xs text-gray-500 truncate">{music.artist}</p>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant={isAlreadyInPlaylist ? "ghost" : "secondary"}
                                                disabled={isAlreadyInPlaylist}
                                                onClick={() => handleAddToPlaylist(music.id)}
                                                leftIcon={isAlreadyInPlaylist ? undefined : <Plus className="h-3 w-3" />}
                                            >
                                                {isAlreadyInPlaylist ? 'Adicionada' : 'Adicionar'}
                                            </Button>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </Modal>
            </div>
        </Layout>
    );
};
