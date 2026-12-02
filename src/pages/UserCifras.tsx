import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Music, Filter, ArrowLeft } from 'lucide-react';
import { useStore } from '../store/useStore';
import type { User } from '../types';
import { Layout } from '../components/layout/Layout';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { usePageTitle } from '../lib/usePageTitle';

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

export const UserCifras = () => {
    const { id } = useParams<{ id: string }>();
    const { fetchCifras, fetchUser, cifras, users, isLoading } = useStore();
    const [selectedCategory, setSelectedCategory] = useState("Todas");
    const [user, setUser] = useState<User | null>(null);
    usePageTitle(user ? `Cifras de ${user.name}` : null);

    useEffect(() => {
        const loadData = async () => {
            if (id) {
                // Try to find user in store first, or fetch
                let foundUser: User | undefined | null = users.find(u => u.id === id);
                if (!foundUser) {
                    foundUser = await fetchUser(id);
                }
                setUser(foundUser || null);

                fetchCifras({
                    authorId: id,
                    category: selectedCategory === "Todas" ? undefined : selectedCategory
                });
            }
        };
        loadData();
    }, [id, fetchCifras, fetchUser, selectedCategory, users]);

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
                            <Music className="h-8 w-8 text-primary-500" />
                            Cifras de {user?.name || 'Usuário'}
                        </h1>
                        <p className="text-gray-500 dark:text-gray-400 mt-2">
                            Todas as cifras publicadas por este usuário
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
                        {cifras.length > 0 ? (
                            cifras.map((cifra, index) => (
                                <Link key={cifra.id} to={`/cifras/${cifra.id}`} className="block group">
                                    <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 flex items-center gap-4 transition-all duration-200 hover:shadow-md hover:border-primary-200 dark:hover:border-primary-800 hover:-translate-y-0.5">
                                        <span className="text-2xl font-bold w-8 text-center text-gray-300 dark:text-gray-600">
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
                            ))
                        ) : (
                            <div className="col-span-full text-center py-12 text-gray-500">
                                Nenhuma cifra encontrada nesta categoria.
                            </div>
                        )}
                    </div>
                )}
            </div>
        </Layout>
    );
};
