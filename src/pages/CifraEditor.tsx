import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Save, ArrowLeft } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { CifraRenderer } from '../components/cifra/CifraRenderer';
import { useToast } from '../components/ui/Toast';

export const CifraEditor = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { cifras, addCifra, updateCifra, currentUser, fetchCifra } = useStore();
    const { toast } = useToast();

    const isEditing = !!id;
    const existingCifra = cifras.find(c => c.id === id);

    const [title, setTitle] = useState('');
    const [artist, setArtist] = useState('');
    const [originalKey, setOriginalKey] = useState('C');
    const [content, setContent] = useState('');
    const [tags, setTags] = useState('');
    const [isPreview, setIsPreview] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (isEditing && id) {
            fetchCifra(id);
        }
    }, [isEditing, id, fetchCifra]);

    useEffect(() => {
        if (isEditing && existingCifra) {
            setTitle(existingCifra.title);
            setArtist(existingCifra.artist);
            setOriginalKey(existingCifra.originalKey);
            setContent(existingCifra.content);
            setTags(existingCifra.tags.join(', '));
        }
    }, [isEditing, existingCifra]);

    const handleSave = async () => {
        if (!title || !artist || !content) {
            toast('Preencha os campos obrigatórios', 'error');
            return;
        }

        if (!currentUser) {
            toast('Você precisa estar logado para salvar', 'error');
            return;
        }

        setIsSaving(true);
        try {
            const cifraData = {
                title,
                artist,
                originalKey,
                content,
                tags: tags.split(',').map(t => t.trim()).filter(Boolean),
                authorId: currentUser.id,
                visibility: 'public' as const,
                category: 'Outros',
            };

            if (isEditing && id) {
                await updateCifra(id, cifraData);
                toast('Cifra atualizada com sucesso!', 'success');
                navigate(`/cifras/${id}`);
            } else {
                await addCifra(cifraData);
                toast('Cifra criada com sucesso!', 'success');
                navigate('/cifras');
            }
        } catch (error) {
            toast('Erro ao salvar cifra', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Layout>
            <div className="max-w-6xl mx-auto h-[calc(100vh-140px)] flex flex-col">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
                            <ArrowLeft className="h-5 w-5" />
                        </Button>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            {isEditing ? 'Editar Cifra' : 'Nova Cifra'}
                        </h1>
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="secondary"
                            onClick={() => setIsPreview(!isPreview)}
                            className="md:hidden"
                        >
                            {isPreview ? 'Editar' : 'Preview'}
                        </Button>
                        <Button leftIcon={<Save className="h-4 w-4" />} onClick={handleSave} isLoading={isSaving}>
                            {isSaving ? 'Salvando...' : 'Salvar'}
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 min-h-0">
                    {/* Editor Column */}
                    <div className={`flex flex-col gap-4 overflow-y-auto pr-2 ${isPreview ? 'hidden md:flex' : 'flex'}`}>
                        <div className="grid grid-cols-2 gap-4">
                            <Input
                                label="Título"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Nome da música"
                            />
                            <Input
                                label="Artista"
                                value={artist}
                                onChange={(e) => setArtist(e.target.value)}
                                placeholder="Nome do artista"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <Input
                                label="Tom Original"
                                value={originalKey}
                                onChange={(e) => setOriginalKey(e.target.value)}
                                placeholder="Ex: C, F#m"
                            />
                            <Input
                                label="Tags (separadas por vírgula)"
                                value={tags}
                                onChange={(e) => setTags(e.target.value)}
                                placeholder="Rock, Pop, MPB"
                            />
                        </div>

                        <div className="flex-1 flex flex-col">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                Conteúdo (Use [Acorde] antes da sílaba)
                            </label>
                            <textarea
                                className="flex-1 w-full p-4 font-mono text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none dark:bg-dark-surface dark:border-dark-border dark:text-white"
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                placeholder="[C]When the night has come..."
                            />
                        </div>
                    </div>

                    {/* Preview Column */}
                    <div className={`flex flex-col bg-gray-50 dark:bg-white/5 rounded-xl border border-gray-100 dark:border-dark-border overflow-hidden ${!isPreview ? 'hidden md:flex' : 'flex'}`}>
                        <div className="p-4 border-b border-gray-100 dark:border-dark-border bg-white dark:bg-dark-surface">
                            <h3 className="font-semibold text-gray-900 dark:text-white">Preview</h3>
                        </div>
                        <div className="flex-1 p-6 overflow-y-auto">
                            <h2 className="text-xl font-bold mb-1">{title || 'Título da Música'}</h2>
                            <p className="text-primary-600 font-medium mb-4">{artist || 'Artista'}</p>
                            <CifraRenderer content={content} />
                        </div>
                    </div>
                </div>
            </div>
        </Layout>
    );
};
