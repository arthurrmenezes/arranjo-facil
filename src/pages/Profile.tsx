import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Music, ListMusic, Settings, UserPlus, UserCheck } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import type { User } from '../types';

export const Profile = () => {
    const { id } = useParams<{ id: string }>();
    const { currentUser, cifras, playlists, fetchCifras, fetchPlaylists, fetchUser, toggleFollow } = useStore();
    const [profileUser, setProfileUser] = useState<User | null>(null);
    const [isFollowing, setIsFollowing] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        const loadUser = async () => {
            if (id && id !== currentUser?.id) {
                setIsLoading(true);
                const user = await fetchUser(id);
                setProfileUser(user);
                setIsLoading(false);
            } else {
                setProfileUser(currentUser);
            }
        };
        loadUser();
    }, [id, currentUser, fetchUser]);

    useEffect(() => {
        if (profileUser) {
            // Fetch content for the profile user
            // Note: fetchCifras and fetchPlaylists currently fetch for currentUser or all. 
            // We might need to filter by authorId in the component or add params to fetch actions.
            // Assuming fetchCifras supports params (it does in useStore implementation: fetchCifras(params)).
            fetchCifras({ authorId: profileUser.id });
            // fetchPlaylists doesn't support params yet in useStore, it fetches all. We filter in component.
            fetchPlaylists();

            if (currentUser && profileUser.id !== currentUser.id) {
                // Check if following (this logic assumes currentUser.following is populated with IDs or objects)
                // The User interface has `following: number`. It doesn't have the list of followed users.
                // The backend `ToggleFollow` returns `isFollowing`.
                // We might need to fetch "am I following this user" status or store it.
                // For now, let's assume we can't know initial state easily without extra endpoint or data.
                // But wait, `currentUser` has `following` count.
                // We need to know if WE follow THEM.
                // The `users` list in store might have updated `followers` count but not "isFollowing" boolean.
                // Let's assume for now we don't show initial state correctly unless we fetch it.
                // Or we can check if `currentUser.following` (if it was a list) contains `profileUser.id`.
                // But `User` interface says `following: number`.
                // We need to update `User` interface or `fetchUser` to return `isFollowing` status for the requester.
                // Or `fetchUser` could return that.
                // For now, I'll skip initial state check or assume false/fetch.
            }
        }
    }, [profileUser, fetchCifras, fetchPlaylists, currentUser]);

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
    const myCifras = cifras.filter(c => c.authorId === profileUser.id);
    const myPlaylists = playlists.filter(p => p.authorId === profileUser.id);

    const handleFollow = async () => {
        if (!currentUser) return;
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
                            <p className="text-gray-700 dark:text-gray-300 max-w-lg">{profileUser.bio}</p>

                            <div className="flex items-center justify-center md:justify-start gap-6 pt-2">
                                <div className="text-center">
                                    <span className="block font-bold text-lg text-gray-900 dark:text-white">{profileUser.followers}</span>
                                    <span className="text-xs text-gray-500 uppercase tracking-wide">Seguidores</span>
                                </div>
                                <div className="text-center">
                                    <span className="block font-bold text-lg text-gray-900 dark:text-white">{profileUser.following}</span>
                                    <span className="text-xs text-gray-500 uppercase tracking-wide">Seguindo</span>
                                </div>
                                <div className="text-center">
                                    <span className="block font-bold text-lg text-gray-900 dark:text-white">{myCifras.length}</span>
                                    <span className="text-xs text-gray-500 uppercase tracking-wide">Cifras</span>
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
                        </div>
                    </div>
                </div>

                {/* Content Tabs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* My Cifras */}
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold flex items-center gap-2">
                                <Music className="h-5 w-5 text-primary-600" /> Cifras
                            </h2>
                            {isOwnProfile && (
                                <Link to="/cifras/new">
                                    <Button variant="ghost" size="sm">Nova</Button>
                                </Link>
                            )}
                        </div>

                        <div className="space-y-3">
                            {myCifras.length > 0 ? myCifras.slice(0, 5).map(cifra => (
                                <Link key={cifra.id} to={`/cifras/${cifra.id}`}>
                                    <Card hoverable className="p-3">
                                        <h3 className="font-medium text-gray-900 dark:text-white">{cifra.title}</h3>
                                        <p className="text-xs text-gray-500">{cifra.artist}</p>
                                    </Card>
                                </Link>
                            )) : (
                                <p className="text-gray-500 text-sm">Nenhuma cifra criada ainda.</p>
                            )}
                            {myCifras.length > 5 && (
                                <Button variant="ghost" className="w-full text-sm">Ver todas</Button>
                            )}
                        </div>
                    </div>

                    {/* My Playlists */}
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold flex items-center gap-2">
                                <ListMusic className="h-5 w-5 text-secondary-600" /> Playlists
                            </h2>
                            <Link to="/playlists">
                                <Button variant="ghost" size="sm">Ver todas</Button>
                            </Link>
                        </div>

                        <div className="space-y-3">
                            {myPlaylists.length > 0 ? myPlaylists.slice(0, 5).map(playlist => (
                                <Link key={playlist.id} to={`/playlists/${playlist.id}`}>
                                    <Card hoverable className="p-3 flex items-center gap-3">
                                        <div className="h-10 w-10 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0">
                                            <ListMusic className="h-5 w-5 text-gray-400" />
                                        </div>
                                        <div>
                                            <h3 className="font-medium text-gray-900 dark:text-white">{playlist.title}</h3>
                                            <p className="text-sm text-gray-500">{playlist.musics?.length || 0} músicas</p>
                                        </div>
                                    </Card>
                                </Link>
                            )) : (
                                <p className="text-gray-500 text-sm">Nenhuma playlist criada ainda.</p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </Layout>
    );
};
