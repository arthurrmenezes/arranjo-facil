import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { profilePath } from '../lib/media';
import { Music, ListMusic, Settings, UserPlus, UserCheck, Plus } from 'lucide-react';
import { useStore } from '../store/useStore';
import { ReportButton } from '../components/moderation/ReportButton';
import { Layout } from '../components/layout/Layout';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { useToast } from '../components/ui/Toast';
import type { User } from '../types';
import { usePageTitle } from '../lib/usePageTitle';

export const Profile = () => {
    const { currentUser, isAuthChecking, cifras, playlists, fetchCifras, fetchPlaylists, fetchUser, toggleFollow, createPlaylist } = useStore();
    // Aceita /users/:id e /:username
    const params = useParams<{ id?: string; handle?: string }>();
    const id = params.id ?? params.handle;
    const navigate = useNavigate();
    const isSelfKey = !id || id === currentUser?.id || id.toLowerCase() === currentUser?.username?.toLowerCase();
    const { toast } = useToast();
    const [profileUser, setProfileUser] = useState<User | null>(null);
    usePageTitle(profileUser ? `${profileUser.name} (@${profileUser.username})` : null);
    const [isFollowing, setIsFollowing] = useState(false);
    // Começa carregando: sem isso, "Usuário não encontrado" piscava antes da primeira resposta
    const [isLoading, setIsLoading] = useState(true);

    // Playlist Creation State
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
    const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
    const [newPlaylistVisibility, setNewPlaylistVisibility] = useState('public');

    useEffect(() => {
        const loadUser = async () => {
            if (id && !isSelfKey) {
                setIsLoading(true);
                const user = await fetchUser(id);
                setProfileUser(user);
                setIsLoading(false);
                // Endereço antigo (/users/<id>) vira /username
                if (user?.username && params.id) navigate(profilePath(user), { replace: true });
            } else {
                setProfileUser(currentUser);
                // Próprio perfil: enquanto a sessão é conferida, ainda não dá para dizer "não autenticado"
                setIsLoading(isAuthChecking && !currentUser);
            }
        };
        loadUser();
    }, [id, isSelfKey, currentUser, isAuthChecking, fetchUser]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (profileUser) {
            // Fetch content for the profile user
            fetchCifras({ authorId: profileUser.id, limit: 50, sort: 'popular' });
            fetchPlaylists({ authorId: profileUser.id, limit: 50 });

            if (currentUser && profileUser.id !== currentUser.id) {
                setIsFollowing(!!profileUser.isFollowing);
            }
        }
    }, [profileUser, fetchCifras, fetchPlaylists, currentUser]);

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
            // Refresh playlists
            fetchPlaylists();
        } catch {
            toast('Erro ao criar playlist', 'error');
        }
    };

    if (!profileUser && !isLoading) {
        return (
            <Layout>
                <div className="text-center py-12">
                    <h2 className="text-xl font-bold">Usuário não encontrado ou não autenticado</h2>
                    {!currentUser && (
                        <Link to="/login">
                            <Button className="mt-4">Entrar</Button>
                        </Link>
                    )}
                </div>
            </Layout>
        );
    }

    if (isLoading || !profileUser) {
        return (
            <Layout>
                <div className="flex justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
                </div>
            </Layout>
        );
    }

    const isOwnProfile = currentUser?.id === profileUser.id;
    const myCifras = cifras
        .filter(c => c.authorId === profileUser.id)
        .sort((a, b) => (b.views || 0) - (a.views || 0));
    const myPlaylists = playlists
        .filter(p => p.authorId === profileUser.id)
        .sort((a, b) => (b.favorites || 0) - (a.favorites || 0));

    const handleFollow = async () => {
        if (!currentUser) {
            toast('Faça login para seguir usuários', 'error');
            return;
        }
        await toggleFollow(profileUser.id);
        setIsFollowing(!isFollowing); // Optimistic update, though store updates too
    };

    return (
        <Layout>
            <div className="max-w-4xl mx-auto space-y-8">
                {/* Profile Header */}
                <div className="bg-white dark:bg-dark-surface rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-dark-border">
                    <div className="flex flex-col md:flex-row items-center gap-6">
                        <Avatar src={profileUser.avatar} size="xl" className="border-4 border-white dark:border-dark-surface shadow-lg" />

                        <div className="flex-1 text-center md:text-left space-y-2">
                            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{profileUser.name}</h1>
                            <p className="text-gray-500 dark:text-gray-400">@{profileUser.username || profileUser.email.split('@')[0]}</p>
                            {profileUser.bio ? (
                                <p className="text-gray-700 dark:text-gray-300 max-w-lg whitespace-pre-wrap">{profileUser.bio}</p>
                            ) : isOwnProfile && (
                                <Link to="/settings" className="text-primary-600 hover:text-primary-700 text-sm">
                                    Adicionar bio
                                </Link>
                            )}

                            <div className="flex items-center justify-center md:justify-start gap-6 pt-2">
                                <div className="text-center">
                                    <span className="block font-bold text-lg text-gray-900 dark:text-white">{myCifras.length || 0}</span>
                                    <span className="text-xs text-gray-500 uppercase tracking-wide">Cifras</span>
                                </div>
                                <div className="text-center">
                                    <Link to={`/users/${profileUser.id}/followers`} className="hover:opacity-80 transition-opacity">
                                        <span className="block font-bold text-lg text-gray-900 dark:text-white">{profileUser.followers || 0}</span>
                                        <span className="text-xs text-gray-500 uppercase tracking-wide">Seguidores</span>
                                    </Link>
                                </div>
                                <div className="text-center">
                                    <Link to={`/users/${profileUser.id}/following`} className="hover:opacity-80 transition-opacity">
                                        <span className="block font-bold text-lg text-gray-900 dark:text-white">{profileUser.following || 0}</span>
                                        <span className="text-xs text-gray-500 uppercase tracking-wide">Seguindo</span>
                                    </Link>
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-2">
                            {isOwnProfile ? (
                                <Link to="/settings">
                                    <Button variant="secondary" leftIcon={<Settings className="h-4 w-4" />}>
                                        Editar Perfil
                                    </Button>
                                </Link>
                            ) : (
                                <Button
                                    variant={isFollowing ? "secondary" : "primary"}
                                    leftIcon={isFollowing ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                                    onClick={handleFollow}
                                >
                                    {isFollowing ? 'Seguindo' : 'Seguir'}
                                </Button>
                            )}
                            {!isOwnProfile && currentUser && (
                                <ReportButton targetType="user" targetId={profileUser.id} variant="icon" />
                            )}
                        </div>
                    </div>
                </div>

                {/* Content Tabs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* My Cifras */}
                    <div className="flex flex-col h-full space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold flex items-center gap-2">
                                <Music className="h-5 w-5 text-primary-600" /> Cifras
                            </h2>
                            {isOwnProfile && (
                                <Link to="/cifras/new">
                                    <Button variant="ghost" size="sm" leftIcon={<Plus className="h-4 w-4" />}>Nova</Button>
                                </Link>
                            )}
                        </div>

                        <div className="space-y-4 flex-1">
                            {myCifras.length > 0 ? myCifras.slice(0, 5).map(cifra => (
                                <Link key={cifra.id} to={`/cifras/${cifra.id}`}>
                                    <Card hoverable className="p-3 flex items-center gap-3">
                                        <div className="h-10 w-10 bg-primary-50 dark:bg-primary-900/20 rounded-lg flex items-center justify-center flex-shrink-0">
                                            <Music className="h-5 w-5 text-primary-500" />
                                        </div>
                                        <div>
                                            <h3 className="font-medium text-gray-900 dark:text-white">{cifra.title}</h3>
                                            <p className="text-xs text-gray-500">{cifra.artist}</p>
                                        </div>
                                    </Card>
                                </Link>
                            )) : (
                                <p className="text-gray-500 text-sm">Nenhuma cifra criada ainda.</p>
                            )}
                        </div>

                        <div className="pt-4 mt-auto">
                            <Link to={`/users/${profileUser.id}/cifras`}>
                                <Button variant="ghost" className="w-full text-sm">Ver todas as cifras</Button>
                            </Link>
                        </div>
                    </div>

                    {/* My Playlists */}
                    <div className="flex flex-col h-full space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold flex items-center gap-2">
                                <ListMusic className="h-5 w-5 text-secondary-600" /> Playlists
                            </h2>
                            {isOwnProfile && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    leftIcon={<Plus className="h-4 w-4" />}
                                    onClick={() => setIsCreateModalOpen(true)}
                                >
                                    Nova
                                </Button>
                            )}
                        </div>

                        <div className="space-y-4 flex-1">
                            {myPlaylists.length > 0 ? myPlaylists.slice(0, 5).map(playlist => (
                                <Link key={playlist.id} to={`/playlists/${playlist.id}`}>
                                    <Card hoverable className="p-3 flex items-center gap-3">
                                        <div className="h-10 w-10 bg-secondary-50 dark:bg-secondary-900/20 rounded-lg flex items-center justify-center flex-shrink-0">
                                            <ListMusic className="h-5 w-5 text-secondary-500" />
                                        </div>
                                        <div>
                                            <h3 className="font-medium text-gray-900 dark:text-white">{playlist.title}</h3>
                                            <p className="text-sm text-gray-500">{playlist.musicsCount ?? playlist.musics?.length ?? 0} músicas</p>
                                        </div>
                                    </Card>
                                </Link>
                            )) : (
                                <p className="text-gray-500 text-sm">Nenhuma playlist criada ainda.</p>
                            )}
                        </div>

                        <div className="pt-4 mt-auto">
                            <Link to={`/users/${profileUser.id}/playlists`}>
                                <Button variant="ghost" className="w-full text-sm">Ver todas as playlists</Button>
                            </Link>
                        </div>
                    </div>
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
