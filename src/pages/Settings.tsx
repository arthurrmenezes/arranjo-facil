import { useState } from 'react';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useStore } from '../store/useStore';
import { useToast } from '../components/ui/Toast';
import { Avatar } from '../components/ui/Avatar';

export const Settings = () => {
    const { currentUser, updateProfile } = useStore();
    const { toast } = useToast();

    const [name, setName] = useState(currentUser?.name || '');
    const [bio, setBio] = useState(currentUser?.bio || '');
    const [email, setEmail] = useState(currentUser?.email || '');
    const [isSaving, setIsSaving] = useState(false);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await updateProfile({ name, bio }); // Email update usually requires more verification, skipping for now or just sending it if backend allows
            toast('Perfil atualizado com sucesso!', 'success');
        } catch (error) {
            toast('Erro ao atualizar perfil', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    if (!currentUser) return null;

    return (
        <Layout>
            <div className="max-w-2xl mx-auto space-y-8">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Configurações</h1>

                <div className="bg-white dark:bg-dark-surface p-6 rounded-xl border border-gray-100 dark:border-dark-border space-y-6">
                    <h2 className="text-lg font-semibold">Perfil Público</h2>

                    <div className="flex items-center gap-6">
                        <Avatar src={currentUser.avatar} size="xl" />
                        <Button variant="secondary" size="sm">Alterar foto</Button>
                    </div>

                    <div className="space-y-4">
                        <Input
                            label="Nome de exibição"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                        <div className="space-y-1">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Bio</label>
                            <textarea
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border dark:text-white resize-none"
                                rows={3}
                                value={bio}
                                onChange={(e) => setBio(e.target.value)}
                            />
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-dark-surface p-6 rounded-xl border border-gray-100 dark:border-dark-border space-y-6">
                    <h2 className="text-lg font-semibold">Conta</h2>
                    <Input
                        label="Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                    <div className="pt-4 border-t border-gray-100 dark:border-dark-border">
                        <h3 className="text-sm font-medium text-red-600 mb-2">Zona de Perigo</h3>
                        <Button variant="danger" size="sm">Excluir conta</Button>
                    </div>
                </div>

                <div className="flex justify-end">
                    <Button size="lg" onClick={handleSave} disabled={isSaving} isLoading={isSaving}>Salvar alterações</Button>
                </div>
            </div>
        </Layout>
    );
};
