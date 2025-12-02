import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui/Button';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';

export const EmailConfirmation = () => {
    const [searchParams] = useSearchParams();
    const userId = searchParams.get('userId');
    const token = searchParams.get('token');

    const { confirmEmail } = useStore();
    const navigate = useNavigate();

    const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');

    useEffect(() => {
        const confirm = async () => {
            if (!userId || !token) {
                setStatus('error');
                return;
            }

            try {
                await confirmEmail(userId, token);
                setStatus('success');
            } catch (error) {
                setStatus('error');
            }
        };

        confirm();
    }, [userId, token, confirmEmail]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black px-4">
            <div className="max-w-md w-full text-center space-y-6 bg-white dark:bg-dark-surface p-8 rounded-xl shadow-lg border border-gray-100 dark:border-dark-border">
                {status === 'loading' && (
                    <>
                        <Loader2 className="h-12 w-12 text-primary-600 animate-spin mx-auto" />
                        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                            Confirmando email...
                        </h2>
                    </>
                )}

                {status === 'success' && (
                    <>
                        <CheckCircle className="h-16 w-16 text-green-500 mx-auto" />
                        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                            Email Confirmado!
                        </h2>
                        <p className="text-gray-600 dark:text-gray-400">
                            Sua conta foi ativada com sucesso. Você já pode fazer login.
                        </p>
                        <Button onClick={() => navigate('/login')} className="w-full">
                            Ir para Login
                        </Button>
                    </>
                )}

                {status === 'error' && (
                    <>
                        <XCircle className="h-16 w-16 text-red-500 mx-auto" />
                        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                            Erro na Confirmação
                        </h2>
                        <p className="text-gray-600 dark:text-gray-400">
                            O link de confirmação é inválido ou expirou.
                        </p>
                        <Button variant="outline" onClick={() => navigate('/login')} className="w-full">
                            Voltar para Login
                        </Button>
                    </>
                )}
            </div>
        </div>
    );
};
