import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';
import api from '../services/api';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui/Button';

/** Página aberta pelo link enviado ao novo e-mail: conclui a troca e pede um novo login. */
export const ConfirmNewEmail = () => {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const userId = params.get('userId');
    const newEmail = params.get('email');
    const token = params.get('token');
    const [status, setStatus] = useState<'loading' | 'success' | 'error'>(userId && newEmail && token ? 'loading' : 'error');
    const started = useRef(false); // o link só vale uma vez; não deixa o modo estrito do React usar duas

    useEffect(() => {
        if (started.current || !userId || !newEmail || !token) return;
        started.current = true;

        api.post('/auth/confirm-email-change', { userId, newEmail, token })
            .then(() => {
                // Todas as sessões foram encerradas pelo servidor: limpa a daqui também
                useStore.getState().logout();
                setStatus('success');
            })
            .catch(() => setStatus('error'));
    }, [userId, newEmail, token]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black px-4">
            <div className="max-w-md w-full text-center space-y-6 bg-white dark:bg-dark-surface p-8 rounded-xl shadow-lg border border-gray-100 dark:border-dark-border">
                {status === 'loading' && (
                    <>
                        <Loader2 className="h-12 w-12 text-primary-600 animate-spin mx-auto" />
                        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Confirmando novo e-mail...</h2>
                    </>
                )}
                {status === 'success' && (
                    <>
                        <CheckCircle className="h-16 w-16 text-green-500 mx-auto" />
                        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">E-mail alterado!</h2>
                        <p className="text-gray-600 dark:text-gray-400">Por segurança, você foi desconectado de todos os aparelhos. Entre de novo com o novo e-mail.</p>
                        <Button onClick={() => navigate('/login')} className="w-full">Ir para o login</Button>
                    </>
                )}
                {status === 'error' && (
                    <>
                        <XCircle className="h-16 w-16 text-red-500 mx-auto" />
                        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Link inválido</h2>
                        <p className="text-gray-600 dark:text-gray-400">O link de confirmação é inválido, já foi usado ou expirou. Peça a troca de e-mail de novo em Configurações.</p>
                        <Button variant="outline" onClick={() => navigate('/settings')} className="w-full">Ir para Configurações</Button>
                    </>
                )}
            </div>
        </div>
    );
};
