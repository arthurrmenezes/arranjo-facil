import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useToast } from '../components/ui/Toast';
import { ArrowLeft, Mail } from 'lucide-react';

export const ForgotPassword = () => {
    const { forgotPassword, isLoading } = useStore();
    const { toast } = useToast();
    const [email, setEmail] = useState('');
    const [isSubmitted, setIsSubmitted] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await forgotPassword(email);
            setIsSubmitted(true);
            toast('Se o email estiver cadastrado, você receberá um link de redefinição.', 'success');
        } catch (error) {
            toast('Erro ao solicitar redefinição de senha.', 'error');
        }
    };

    if (isSubmitted) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black px-4">
                <div className="max-w-md w-full space-y-8 text-center">
                    <div className="mx-auto h-12 w-12 bg-green-100 dark:bg-green-900/20 rounded-full flex items-center justify-center">
                        <Mail className="h-6 w-6 text-green-600 dark:text-green-400" />
                    </div>
                    <h2 className="mt-6 text-3xl font-extrabold text-gray-900 dark:text-white">
                        Verifique seu email
                    </h2>
                    <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                        Enviamos um link de redefinição de senha para <strong>{email}</strong>.
                    </p>
                    <div className="mt-6">
                        <Link to="/login">
                            <Button variant="outline" className="w-full">
                                Voltar para o Login
                            </Button>
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black px-4">
            <div className="max-w-md w-full space-y-8">
                <div>
                    <Link to="/login" className="flex items-center text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 mb-4">
                        <ArrowLeft className="h-4 w-4 mr-1" />
                        Voltar
                    </Link>
                    <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900 dark:text-white">
                        Esqueceu sua senha?
                    </h2>
                    <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
                        Digite seu email e enviaremos um link para redefinir sua senha.
                    </p>
                </div>
                <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
                    <Input
                        label="Email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="seu@email.com"
                    />

                    <Button
                        type="submit"
                        className="w-full"
                        isLoading={isLoading}
                    >
                        Enviar Link de Redefinição
                    </Button>
                </form>
            </div>
        </div>
    );
};
