import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ListMusic, ArrowLeft } from 'lucide-react';
import { useStore } from '../store/useStore';
import type { User } from '../types';
import { Layout } from '../components/layout/Layout';
import { usePageTitle } from '../lib/usePageTitle';

export const UserPlaylists = () => {
    const { id } = useParams<{ id: string }>();
    const { fetchPlaylists, fetchUser, playlists, users, isLoading } = useStore();
    const [user, setUser] = useState<User | null>(null);
    usePageTitle(user ? `Playlists de ${user.name}` : null);

    useEffect(() => {
        const loadData = async () => {
            if (id) {
                let foundUser: User | undefined | null = users.find(u => u.id === id);
                if (!foundUser) {
                    foundUser = await fetchUser(id);
                }
                setUser(foundUser || null);

                fetchPlaylists({
                    authorId: id
                });
            }
        };
        loadData();
    }, [id, fetchPlaylists, fetchUser, users]);

    return (
        <Layout>
            <div className="container mx-auto px-4 py-8">
                <Link to={`/users/${id}`} className="inline-flex items-center text-gray-500 hover:text-primary-600 mb-6 transition-colors">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Voltar para Perfil
                </Link>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                            <ListMusic className="h-8 w-8 text-secondary-500" />
                            Playlists de {user?.name || 'Usuário'}
                        </h1>
                        <p className="text-gray-500 dark:text-gray-400 mt-2">
                            Todas as playlists publicadas por este usuário
                        </p>
                    </div>
                </div>

                {isLoading ? (
                    <div className="flex justify-center py-20">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-secondary-500"></div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {playlists.length > 0 ? (
                            playlists.map((playlist, index) => (
                                <Link key={playlist.id} to={`/playlists/${playlist.id}`} className="block group">
                                    <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 flex items-center gap-4 transition-all duration-200 hover:shadow-md hover:border-secondary-200 dark:hover:border-secondary-800 hover:-translate-y-0.5">
                                        <span className="text-2xl font-bold w-8 text-center text-gray-300 dark:text-gray-600">
                                            {index + 1}
                                        </span>
                                        <div className="flex-1 min-w-0">
                                            <h4 className="font-bold text-gray-900 dark:text-white truncate group-hover:text-secondary-600 transition-colors">
                                                {playlist.title}
                                            </h4>
                                            <div className="flex items-center gap-2 text-xs text-gray-500">
                                                <span>{playlist.musicsCount ?? playlist.musics?.length ?? 0} músicas</span>
                                                <span>•</span>
                                                <span>{playlist.favorites || 0} curtidas</span>
                                            </div>
                                        </div>
                                    </div>
                                </Link>
                            ))
                        ) : (
                            <div className="col-span-full text-center py-12 text-gray-500">
                                Nenhuma playlist encontrada.
                            </div>
                        )}
                    </div>
                )}
            </div>
        </Layout>
    );
};
