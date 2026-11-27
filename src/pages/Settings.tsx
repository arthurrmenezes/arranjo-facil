import { useState } from 'react';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useStore } from '../store/useStore';
import { useToast } from '../components/ui/Toast';
import { ImageUpload } from '../components/ui/ImageUpload';
import { ActiveSessions } from '../components/settings/ActiveSessions';
import { ChangePassword } from '../components/settings/ChangePassword';
import { ChangeEmail } from '../components/settings/ChangeEmail';
import { User as UserIcon } from 'lucide-react';
import { errorText } from '../lib/errors';

export const Settings = () => {
    const { currentUser, updateProfile } = useStore();
    const { toast } = useToast();

    const [name, setName] = useState(currentUser?.name || '');
    const [username, setUsername] = useState(currentUser?.username || '');
    const [bio, setBio] = useState(currentUser?.bio || '');
    const [isSaving, setIsSaving] = useState(false);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await updateProfile({ name, username, bio }); // o e-mail tem fluxo próprio (ChangeEmail), com confirmação
            toast('Perfil atualizado com sucesso!', 'success');
        } catch (error) {
            toast(errorText(error, 'Erro ao atualizar perfil'), 'error');
        } finally {
            setIsSaving(false);
        }
    };

    // Foto salva na hora (não depende do botão "Salvar")
    const handleAvatarChange = async (url: string | null) => {
        if (!currentUser) return;
        try {
            await updateProfile({ name: currentUser.name, username: currentUser.username, bio: currentUser.bio, avatar: url ?? '' });
            toast(url ? 'Foto atualizada!' : 'Foto removida', 'success');
        } catch (error) {
            toast(errorText(error, 'Erro ao salvar a foto'), 'error');
        }
    };

    const handleDeleteAccount = async () => {
        if (!window.confirm('Tem certeza que deseja excluir sua conta? Esta ação é irreversível.')) {
            return;
        }

        try {
            await useStore.getState().deleteAccount();
            toast('Conta excluída com sucesso.', 'success');
        } catch {
            toast('Erro ao excluir conta.', 'error');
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
                        <ImageUpload
                            kind="avatar"
                            value={currentUser.avatar}
                            onChange={handleAvatarChange}
                            placeholder={<UserIcon className="h-10 w-10" />}
                            className="h-24 w-24 shrink-0"
                        />
                        <div className="text-sm text-gray-500">
                            <p className="font-medium text-gray-700 dark:text-gray-300">Foto de perfil</p>
                            <p>Clique na foto para trocar. JPG, PNG ou WebP — ajustamos o tamanho automaticamente.</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <Input
                            label="Nome de exibição"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                        <Input
                            label="Nome de usuário (@)"
                            value={username}
                            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))}
                            placeholder="seu_usuario"
                        />
                        <div className="space-y-1">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Bio</label>
                            <textarea
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border dark:text-white resize-none"
                                rows={3}
                                maxLength={150}
                                value={bio}
                                onChange={(e) => setBio(e.target.value)}
                            />
                            <div className="text-right text-xs text-gray-500 dark:text-gray-400">
                                {bio.length}/150
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-dark-surface p-6 rounded-xl border border-gray-100 dark:border-dark-border space-y-6">
                    <h2 className="text-lg font-semibold">Conta</h2>
                    <ChangeEmail currentEmail={currentUser.email} hasPassword={currentUser.hasPassword !== false} />
                    <div className="pt-4 border-t border-gray-100 dark:border-dark-border">
                        <ChangePassword hasPassword={currentUser.hasPassword !== false} />
                    </div>
                    <div className="pt-4 border-t border-gray-100 dark:border-dark-border">
                        <ActiveSessions />
                    </div>
                    <div className="pt-4 border-t border-gray-100 dark:border-dark-border">
                        <h3 className="text-sm font-medium text-red-600 mb-2">Zona de Perigo</h3>
                        <Button variant="danger" size="sm" onClick={handleDeleteAccount}>Excluir conta</Button>
                    </div>
                </div>

                <div className="flex justify-end">
                    <Button size="lg" onClick={handleSave} disabled={isSaving} isLoading={isSaving}>Salvar alterações</Button>
                </div>
            </div>
        </Layout>
    );
};
