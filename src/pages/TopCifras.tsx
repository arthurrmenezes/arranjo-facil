import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Music, Filter } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

const CATEGORIES = [
    "Todas",
    "Sertanejo",
    "Gospel",
    "MPB",
    "Rock",
    "Pop",
    "Pagode",
    "Samba",
    "Forró",
    "Outros"
];

export const TopCifras = () => {
    const { fetchCifras, cifras, isLoading } = useStore();
    const [selectedCategory, setSelectedCategory] = useState("Todas");

    useEffect(() => {
        fetchCifras({
            limit: 100,
            sort: 'popular',
            category: selectedCategory === "Todas" ? undefined : selectedCategory
        });
    }, [fetchCifras, selectedCategory]);

    return (
        <Layout>
            <div className="container mx-auto px-4 py-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                            <Music className="h-8 w-8 text-primary-500" />
                            Top 100 Cifras
                        </h1>
                        <p className="text-gray-500 dark:text-gray-400 mt-2">
                            As músicas mais tocadas da comunidade
                        </p>
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 no-scrollbar">
                        <Filter className="h-5 w-5 text-gray-400 mr-2 flex-shrink-0" />
                        {CATEGORIES.map((category) => (
                            <Button
                                key={category}
                                variant={selectedCategory === category ? 'primary' : 'outline'}
                                size="sm"
                                onClick={() => setSelectedCategory(category)}
                                className="whitespace-nowrap"
                            >
                                {category}
                            </Button>
                        ))}
                    </div>
                </div>

                {isLoading ? (
                    <div className="flex justify-center py-20">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {cifras.map((cifra, index) => (
                            <Link key={cifra.id} to={`/cifras/${cifra.id}`} className="block group">
                                <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 flex items-center gap-4 transition-all duration-200 hover:shadow-md hover:border-primary-200 dark:hover:border-primary-800 hover:-translate-y-0.5">
                                    <span className={`text-2xl font-bold w-8 text-center ${index < 3 ? 'text-primary-500' : 'text-gray-300 dark:text-gray-600'}`}>
                                        {index + 1}
                                    </span>
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-bold text-gray-900 dark:text-white truncate group-hover:text-primary-600 transition-colors">
                                            {cifra.title}
                                        </h4>
                                        <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
                                            {cifra.artist}
                                        </p>
                                    </div>
                                    <div className="flex flex-col items-end gap-1">
                                        <Badge variant="secondary" className="text-xs font-mono">
                                            Tom: {cifra.originalKey}
                                        </Badge>
                                        {cifra.category && (
                                            <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                                                {cifra.category}
                                            </span>
                                        )}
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
