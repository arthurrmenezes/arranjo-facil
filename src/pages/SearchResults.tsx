import { profilePath } from '../lib/media';
import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Music, ListMusic, User as UserIcon, Search } from 'lucide-react';

type FilterType = 'all' | 'cifras' | 'playlists' | 'users';

export const SearchResults = () => {
    const [searchParams] = useSearchParams();
    const query = searchParams.get('q') || '';
    const { searchGlobal, searchResults, isLoading } = useStore();
    const [activeFilter, setActiveFilter] = useState<FilterType>('all');

    useEffect(() => {
        if (query) {
            searchGlobal(query);
        }
    }, [query, searchGlobal]);

    const { musics, playlists, users } = searchResults;

    const hasResults = musics.length > 0 || playlists.length > 0 || users.length > 0;

    return (
        <Layout>
            <div className="max-w-5xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
                        Resultados para "{query}"
                    </h1>
                    <p className="text-gray-500 dark:text-gray-400">
                        Encontramos {musics.length} cifras, {playlists.length} playlists e {users.length} perfis.
                    </p>
                </div>

                {/* Filters */}
                <div className="flex gap-2 mb-8 overflow-x-auto pb-2">
                    <FilterButton
                        active={activeFilter === 'all'}
                        onClick={() => setActiveFilter('all')}
                        label="Todos"
                    />
                    <FilterButton
                        active={activeFilter === 'cifras'}
                        onClick={() => setActiveFilter('cifras')}
                        label="Cifras"
                        count={musics.length}
                    />
                    <FilterButton
                        active={activeFilter === 'playlists'}
                        onClick={() => setActiveFilter('playlists')}
                        label="Playlists"
                        count={playlists.length}
                    />
                    <FilterButton
                        active={activeFilter === 'users'}
                        onClick={() => setActiveFilter('users')}
                        label="Perfis"
                        count={users.length}
                    />
                </div>

                {isLoading ? (
                    <div className="flex justify-center py-12">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
                    </div>
                ) : !hasResults ? (
                    <div className="text-center py-12 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-dark-border">
                        <Search className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                        <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">Nenhum resultado encontrado</h3>
                        <p className="text-gray-500 dark:text-gray-400">Tente buscar por outros termos.</p>
                    </div>
                ) : (
                    <div className="space-y-12">
                        {/* Cifras Section */}
                        {(activeFilter === 'all' || activeFilter === 'cifras') && musics.length > 0 && (
                            <section>
                                <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                                    <Music className="h-5 w-5 text-primary-500" /> Cifras
                                </h2>
                                <div className="grid gap-4">
                                    {musics.map((music) => (
                                        <Link key={music.id} to={`/cifras/${music.id}`} className="block group">
                                            <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 transition-all hover:shadow-md hover:border-primary-200 dark:hover:border-primary-800">
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <h3 className="font-bold text-gray-900 dark:text-white group-hover:text-primary-600 transition-colors">
                                                            {music.title}
                                                        </h3>
                                                        <p className="text-sm text-gray-500 dark:text-gray-400">
                                                            {music.artist}
                                                        </p>
                                                        {music.snippet && (
                                                            <p className="mt-1 text-sm italic text-gray-600 dark:text-gray-300">
                                                                “{music.snippet}”
                                                            </p>
                                                        )}
                                                    </div>
                                                    <Badge variant="secondary" className="text-xs">
                                                        {music.category}
                                                    </Badge>
                                                </div>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        )}

                        {/* Playlists Section */}
                        {(activeFilter === 'all' || activeFilter === 'playlists') && playlists.length > 0 && (
                            <section>
                                <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                                    <ListMusic className="h-5 w-5 text-secondary-500" /> Playlists
                                </h2>
                                <div className="grid gap-4">
                                    {playlists.map((playlist) => (
                                        <Link key={playlist.id} to={`/playlists/${playlist.id}`} className="block group">
                                            <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 transition-all hover:shadow-md hover:border-secondary-200 dark:hover:border-secondary-800">
                                                <div className="flex items-center gap-4">
                                                    <div className="h-12 w-12 bg-secondary-100 dark:bg-secondary-900/30 rounded-lg flex items-center justify-center text-secondary-600 dark:text-secondary-400">
                                                        <ListMusic className="h-6 w-6" />
                                                    </div>
                                                    <div>
                                                        <h3 className="font-bold text-gray-900 dark:text-white group-hover:text-secondary-600 transition-colors">
                                                            {playlist.title}
                                                        </h3>
                                                        <p className="text-sm text-gray-500 dark:text-gray-400">
                                                            por {playlist.author?.name} • {playlist.musicsCount ?? playlist.musics?.length ?? 0} músicas
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        )}

                        {/* Users Section */}
                        {(activeFilter === 'all' || activeFilter === 'users') && users.length > 0 && (
                            <section>
                                <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                                    <UserIcon className="h-5 w-5 text-accent-500" /> Perfis
                                </h2>
                                <div className="grid gap-4">
                                    {users.map((user) => (
                                        <Link key={user.id} to={profilePath(user)} className="block group">
                                            <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 transition-all hover:shadow-md hover:border-accent-200 dark:hover:border-accent-800">
                                                <div className="flex items-center gap-4">
                                                    <Avatar src={user.avatar} alt={user.name} size="md" />
                                                    <div>
                                                        <h3 className="font-bold text-gray-900 dark:text-white group-hover:text-accent-600 transition-colors">
                                                            {user.name}
                                                        </h3>
                                                        <p className="text-sm text-gray-500 dark:text-gray-400">
                                                            @{user.username} • {user.followers} seguidores
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>
                )}
            </div>
        </Layout>
    );
};

const FilterButton = ({ active, onClick, label, count }: { active: boolean, onClick: () => void, label: string, count?: number }) => (
    <button
        onClick={onClick}
        className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${active
                ? 'bg-primary-600 text-white'
                : 'bg-white dark:bg-dark-surface text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 border border-gray-200 dark:border-dark-border'
            }`}
    >
        {label} {count !== undefined && <span className="ml-1 opacity-75">({count})</span>}
    </button>
);
