import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { Mail, CheckCircle, ArrowRight, Loader2 } from 'lucide-react';

export const RegistrationSuccess = () => {
    const location = useLocation();
    const email = location.state?.email || 'seu email';
    const { resendConfirmationEmail } = useStore();
    const { toast } = useToast();
    const [isResending, setIsResending] = useState(false);
    const [cooldown, setCooldown] = useState(0);

    useEffect(() => {
        let interval: ReturnType<typeof setInterval>;
        if (cooldown > 0) {
            interval = setInterval(() => {
                setCooldown((prev) => prev - 1);
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [cooldown]);

    const handleResend = async () => {
        if (!email || email === 'seu email') return;

        setIsResending(true);
        try {
            await resendConfirmationEmail(email);
            toast('Email de confirmação reenviado!', 'success');
            setCooldown(60); // 60 seconds cooldown
        } catch (error) {
            toast('Erro ao reenviar email.', 'error');
        } finally {
            setIsResending(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black px-4">
            <div className="max-w-md w-full text-center space-y-8 bg-white dark:bg-dark-surface p-8 rounded-2xl shadow-xl border border-gray-100 dark:border-dark-border">
                <div className="relative">
                    <div className="mx-auto h-20 w-20 bg-green-100 dark:bg-green-900/20 rounded-full flex items-center justify-center mb-6">
                        <Mail className="h-10 w-10 text-green-600 dark:text-green-400" />
                    </div>
                    <div className="absolute top-0 right-1/2 translate-x-10 -translate-y-2 bg-white dark:bg-dark-surface rounded-full p-1">
                        <CheckCircle className="h-6 w-6 text-green-500 fill-current" />
                    </div>
                </div>

                <div className="space-y-4">
                    <h2 className="text-3xl font-bold text-gray-900 dark:text-white">
                        Conta criada com sucesso!
                    </h2>
                    <p className="text-gray-600 dark:text-gray-400 text-lg">
                        Enviamos um link de confirmação para:
                        <br />
                        <span className="font-semibold text-gray-900 dark:text-white mt-2 block">{email}</span>
                    </p>
                    <p className="text-sm text-gray-500 dark:text-gray-500">
                        Por favor, verifique sua caixa de entrada (e spam) e clique no link para ativar sua conta.
                    </p>
                </div>

                <div className="pt-4 space-y-4">
                    <Link to="/login" className="block w-full">
                        <Button className="w-full h-12 text-lg">
                            Ir para Login <ArrowRight className="ml-2 h-5 w-5" />
                        </Button>
                    </Link>

                    <div className="text-sm text-gray-400 flex items-center justify-center gap-2">
                        Não recebeu o email?
                        <button
                            onClick={handleResend}
                            disabled={isResending || cooldown > 0}
                            className="text-primary-600 hover:underline font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                        >
                            {isResending && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
                            {cooldown > 0 ? `Reenviar em ${cooldown}s` : 'Reenviar'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
