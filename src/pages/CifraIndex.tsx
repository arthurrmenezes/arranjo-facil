import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, Heart, Music, Eye, Loader2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Layout } from '../components/layout/Layout';

type SortOption = 'newest' | 'oldest' | 'a-z' | 'z-a' | 'popular' | 'favorites';
type FilterOption = 'library' | 'mine' | 'favorites';

import { formatCount } from '../lib/utils';
import { CATEGORIES } from '../lib/constants';

export const CifraIndex = () => {
    const { fetchCifras, cifras, isAuthenticated, isLoading } = useStore();
    const [search, setSearch] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [sortBy, setSortBy] = useState<SortOption>('newest');
    const [filterBy, setFilterBy] = useState<FilterOption>('library');
    // A lista do store pode ter vindo de outra página: só mostra depois da primeira busca daqui
    const [loaded, setLoaded] = useState(false);

    // Busca de novo quando os filtros mudam. A categoria é filtrada na API: antes os botões
    // eram montados com as tags das 50 cifras carregadas e filtravam só essas.
    useEffect(() => {
        const timer = setTimeout(() => {
            fetchCifras({
                search: search.trim() || undefined,
                filter: filterBy,
                sort: sortBy,
                category: selectedCategory ?? undefined,
                limit: 50
            }).then(() => setLoaded(true));
        }, search ? 300 : 0); // Espera parar de digitar; clique em filtro busca na hora

        return () => clearTimeout(timer);
    }, [fetchCifras, search, filterBy, sortBy, selectedCategory]);

    const filteredCifras = loaded ? cifras : [];

    return (
        <Layout>
            <div className="space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Cifras</h1>
                        <p className="text-gray-500 dark:text-gray-400">Explore o seu repertório</p>
                    </div>

                    {isAuthenticated && (
                        <Link to="/cifras/new">
                            <Button leftIcon={<Plus className="h-4 w-4" />}>
                                Nova Cifra
                            </Button>
                        </Link>
                    )}
                </div>

                <div className="flex flex-col gap-6">
                    <div className="flex gap-4">
                        <div className="flex-1">
                            <Input
                                placeholder="Buscar por música, artista ou trecho da letra..."
                                leftIcon={<Search className="h-5 w-5 text-gray-400" />}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="h-12 text-lg shadow-sm"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value as SortOption)}
                                className="h-12 px-4 rounded-lg border border-gray-300 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border dark:text-white cursor-pointer"
                            >
                                <option value="newest">Mais recentes</option>
                                <option value="oldest">Mais antigas</option>
                                <option value="popular">Popularidade</option>
                                <option value="favorites">Mais Curtidas</option>
                                <option value="a-z">A-Z</option>
                                <option value="z-a">Z-A</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
                        <div className="flex gap-2 overflow-x-auto pb-2 md:pb-0 no-scrollbar w-full md:w-auto">
                            <Button
                                variant={selectedCategory === null ? 'primary' : 'secondary'}
                                size="sm"
                                onClick={() => setSelectedCategory(null)}
                                className="whitespace-nowrap"
                            >
                                Todas
                            </Button>
                            {CATEGORIES.map(cat => (
                                <Button
                                    key={cat}
                                    variant={selectedCategory === cat ? 'primary' : 'secondary'}
                                    size="sm"
                                    onClick={() => setSelectedCategory(cat)}
                                    className="whitespace-nowrap"
                                >
                                    {cat}
                                </Button>
                            ))}
                        </div>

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

                {!loaded || (isLoading && filteredCifras.length === 0) ? (
                    <div className="flex justify-center py-12" role="status" aria-label="Carregando">
                        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                    </div>
                ) : filteredCifras.length === 0 ? (
                    <div className="text-center py-12">
                        <div className="bg-gray-100 dark:bg-gray-800 rounded-full p-4 inline-flex mb-4">
                            <Music className="h-8 w-8 text-gray-400" />
                        </div>
                        <h3 className="text-lg font-medium text-gray-900 dark:text-white">Nenhuma cifra encontrada</h3>
                        <p className="text-gray-500 dark:text-gray-400 mt-1">
                            Tente buscar por outro termo ou limpe os filtros.
                        </p>
                        {isAuthenticated && (
                            <Link to="/cifras/new" className="mt-4 inline-block">
                                <Button variant="outline">Criar cifra</Button>
                            </Link>
                        )}
                    </div>
                ) : (
                    <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
                        {filteredCifras.map((cifra) => (
                            <Link key={cifra.id} to={`/cifras/${cifra.id}`}>
                                <Card hoverable className="h-full flex flex-col">
                                    <CardContent className="flex-1 p-4">
                                        <div className="flex flex-col gap-2">
                                            {/* Row 1: Title and Views */}
                                            <div className="flex justify-between items-start">
                                                <h3 className="font-semibold text-gray-900 dark:text-white line-clamp-1 text-lg flex-1 mr-2">
                                                    {cifra.title}
                                                </h3>
                                                <div className="flex items-center text-xs text-gray-400 gap-1 shrink-0">
                                                    <Eye className="h-4 w-4" />
                                                    {formatCount(cifra.views || 0)}
                                                </div>
                                            </div>

                                            {/* Row 2: Artist and Favorites */}
                                            <div className="flex justify-between items-center">
                                                <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-1">
                                                    {cifra.artist}
                                                </p>
                                                <div className="flex items-center text-xs text-gray-400 gap-1 shrink-0">
                                                    <Heart className="h-4 w-4 text-red-500 fill-current" />
                                                    {formatCount(cifra.favorites)}
                                                </div>
                                            </div>

                                            {/* Row 3: Tags */}
                                            <div className="flex flex-wrap gap-2 mt-2">
                                                {cifra.tags.slice(0, 3).map(tag => (
                                                    <Badge key={tag} variant="secondary" className="text-xs">
                                                        {tag}
                                                    </Badge>
                                                ))}
                                                {cifra.tags.length > 3 && (
                                                    <Badge variant="outline" className="text-xs">+{cifra.tags.length - 3}</Badge>
                                                )}
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            </Link>
                        ))}
                    </div>
                )}
            </div>
        </Layout>
    );
};
