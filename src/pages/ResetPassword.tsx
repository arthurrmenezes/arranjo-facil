import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useToast } from '../components/ui/Toast';
import { Lock } from 'lucide-react';

export const ResetPassword = () => {
    const [searchParams] = useSearchParams();
    const email = searchParams.get('email');
    const token = searchParams.get('token');

    const { resetPassword, isLoading } = useStore();
    const { toast } = useToast();
    const navigate = useNavigate();

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (newPassword !== confirmPassword) {
            toast('As senhas não coincidem.', 'error');
            return;
        }

        if (!email || !token) {
            toast('Link inválido.', 'error');
            return;
        }

        try {
            await resetPassword(email, token, newPassword);
            toast('Senha alterada com sucesso!', 'success');
            navigate('/login');
        } catch (error: any) {
            // Mostra o motivo real (ex.: senha muito comum, link expirado)
            toast(typeof error?.response?.data === 'string' ? error.response.data : 'Erro ao redefinir senha. O link pode ter expirado.', 'error');
        }
    };

    if (!email || !token) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black">
                <div className="text-center">
                    <h2 className="text-xl font-bold text-red-600">Link Inválido</h2>
                    <p className="text-gray-600 dark:text-gray-400 mt-2">
                        O link de redefinição de senha é inválido ou está incompleto.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black px-4">
            <div className="max-w-md w-full space-y-8">
                <div className="text-center">
                    <div className="mx-auto h-12 w-12 bg-primary-100 dark:bg-primary-900/20 rounded-full flex items-center justify-center">
                        <Lock className="h-6 w-6 text-primary-600 dark:text-primary-400" />
                    </div>
                    <h2 className="mt-6 text-3xl font-extrabold text-gray-900 dark:text-white">
                        Redefinir Senha
                    </h2>
                    <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                        Crie uma nova senha para sua conta.
                    </p>
                </div>
                <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
                    <Input
                        label="Nova Senha"
                        type="password"
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        minLength={8}
                    />
                    <Input
                        label="Confirmar Nova Senha"
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        minLength={8}
                    />

                    <Button
                        type="submit"
                        className="w-full"
                        isLoading={isLoading}
                    >
                        Alterar Senha
                    </Button>
                </form>
            </div>
        </div>
    );
};
