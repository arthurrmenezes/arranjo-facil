import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Heart, Share2, Edit, Play, Minus, Plus } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { CifraRenderer } from '../components/cifra/CifraRenderer';
import { useToast } from '../components/ui/Toast';

export const CifraView = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { cifras, users, currentUser, toggleFavoriteCifra, fetchCifra, isLoading } = useStore();
    const { toast } = useToast();

    const [transpose, setTranspose] = useState(0);
    const [fontSize, setFontSize] = useState(16);

    useEffect(() => {
        if (id) {
            fetchCifra(id);
        }
    }, [fetchCifra, id]);

    const cifra = cifras.find(c => c.id === id);
    const author = users.find(u => u.id === cifra?.authorId);

    if (!cifra) {
        return (
            <Layout>
                <div className="text-center py-12">
                    <h2 className="text-xl font-bold">Cifra não encontrada</h2>
                    <Button onClick={() => navigate('/cifras')} className="mt-4">Voltar</Button>
                </div>
            </Layout>
        );
    }

    const isOwner = currentUser?.id === cifra.authorId;

    const handleTranspose = (amount: number) => {
        setTranspose(prev => prev + amount);
    };

    const handleShare = () => {
        navigator.clipboard.writeText(window.location.href);
        toast('Link copiado para a área de transferência!', 'success');
    };

    return (
        <Layout>
            <div className="max-w-4xl mx-auto space-y-6">
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between gap-4 border-b border-gray-100 dark:border-dark-border pb-6">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-1">{cifra.title}</h1>
                        <p className="text-xl text-primary-600 font-medium mb-3">{cifra.artist}</p>

                        <div className="flex items-center gap-4 text-sm text-gray-500">
                            <div className="flex items-center gap-2">
                                <Avatar src={author?.avatar} size="sm" />
                                <span>Enviado por <span className="font-medium text-gray-900 dark:text-gray-300">{author?.name || 'Desconhecido'}</span></span>
                            </div>
                            <span>•</span>
                            <span>Tom: <strong className="text-gray-900 dark:text-gray-300">{cifra.originalKey}</strong></span>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-2 items-start">
                        <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Heart className={cifra.favorites > 0 ? "fill-red-500 text-red-500" : ""} />}
                            onClick={() => toggleFavoriteCifra(cifra.id)}
                        >
                            {cifra.favorites}
                        </Button>
                        <Button variant="secondary" size="sm" leftIcon={<Share2 className="h-4 w-4" />} onClick={handleShare}>
                            Compartilhar
                        </Button>
                        {isOwner && (
                            <Link to={`/cifras/${cifra.id}/edit`}>
                                <Button variant="secondary" size="sm" leftIcon={<Edit className="h-4 w-4" />}>
                                    Editar
                                </Button>
                            </Link>
                        )}
                        <Link to={`/play/${cifra.id}`}>
                            <Button leftIcon={<Play className="h-4 w-4" />}>
                                Tocar
                            </Button>
                        </Link>
                    </div>
                </div>

                {/* Controls */}
                <div className="bg-gray-50 dark:bg-white/5 p-4 rounded-xl flex flex-wrap gap-6 items-center justify-between sticky top-20 z-10 backdrop-blur-sm bg-opacity-90 border border-gray-100 dark:border-dark-border shadow-sm">
                    <div className="flex items-center gap-4">
                        <span className="text-sm font-medium text-gray-500 uppercase tracking-wider">Tom</span>
                        <div className="flex items-center gap-2 bg-white dark:bg-dark-surface rounded-lg p-1 border border-gray-200 dark:border-gray-700">
                            <button
                                onClick={() => handleTranspose(-1)}
                                className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                                title="-1 Semitom"
                            >
                                <Minus className="h-4 w-4" />
                            </button>
                            <span className="w-8 text-center font-bold text-primary-600">
                                {transpose > 0 ? `+${transpose}` : transpose}
                            </span>
                            <button
                                onClick={() => handleTranspose(1)}
                                className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                                title="+1 Semitom"
                            >
                                <Plus className="h-4 w-4" />
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <span className="text-sm font-medium text-gray-500 uppercase tracking-wider">Texto</span>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setFontSize(s => Math.max(12, s - 2))}
                                className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm font-bold"
                            >
                                A-
                            </button>
                            <button
                                onClick={() => setFontSize(s => Math.min(32, s + 2))}
                                className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-lg font-bold"
                            >
                                A+
                            </button>
                        </div>
                    </div>
                </div>

                {/* Content */}
                <div className="bg-white dark:bg-dark-surface p-6 rounded-xl shadow-sm border border-gray-100 dark:border-dark-border min-h-[500px]">
                    <CifraRenderer
                        content={cifra.content}
                        transpose={transpose}
                        fontSize={fontSize}
                    />
                </div>

                {/* Tags */}
                <div className="flex gap-2">
                    {cifra.tags.map(tag => (
                        <Badge key={tag} variant="outline">#{tag}</Badge>
                    ))}
                </div>
            </div>
        </Layout>
    );
};
