import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ListMusic } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';

export const TopPlaylists = () => {
    const { fetchPlaylists, playlists, isLoading } = useStore();

    useEffect(() => {
        fetchPlaylists({ limit: 100, sort: 'popular' });
    }, [fetchPlaylists]);

    return (
        <Layout>
            <div className="container mx-auto px-4 py-8">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                        <ListMusic className="h-8 w-8 text-secondary-500" />
                        Top 100 Playlists
                    </h1>
                    <p className="text-gray-500 dark:text-gray-400 mt-2">
                        As playlists mais seguidas da comunidade
                    </p>
                </div>

                {isLoading ? (
                    <div className="flex justify-center py-20">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-secondary-500"></div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {playlists.map((playlist, index) => (
                            <Link key={playlist.id} to={`/playlists/${playlist.id}`} className="block group">
                                <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 flex items-center gap-4 transition-all duration-200 hover:shadow-md hover:border-secondary-200 dark:hover:border-secondary-800 hover:-translate-y-0.5">
                                    <span className={`text-2xl font-bold w-8 text-center ${index < 3 ? 'text-secondary-500' : 'text-gray-300 dark:text-gray-600'}`}>
                                        {index + 1}
                                    </span>
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-bold text-gray-900 dark:text-white truncate group-hover:text-secondary-600 transition-colors">
                                            {playlist.title}
                                        </h4>
                                        <div className="flex items-center gap-2 text-xs text-gray-500">
                                            <span className="truncate max-w-[100px]">por {playlist.author?.name}</span>
                                            <span>•</span>
                                            <span>{playlist.musicsCount ?? playlist.musics?.length ?? 0} músicas</span>
                                        </div>
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </div>
        </Layout>
    );
};
