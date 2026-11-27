import React, { useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { GOOGLE_ENABLED } from '../lib/config';
import type { CredentialResponse } from '@react-oauth/google';
import { Link, useNavigate } from 'react-router-dom';
import { Music } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useToast } from '../components/ui/Toast';
import api from '../services/api';

export const Login = () => {
    const navigate = useNavigate();
    const { login, loginWithGoogle } = useStore();
    const { toast } = useToast();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const response = await api.post('/auth/login', { email, password });
            const { token, refreshToken, user } = response.data;
            login(token, refreshToken, user);
            toast('Login realizado com sucesso!', 'success');
            navigate('/');
        } catch (error: any) {
            console.error(error);
            toast(error.response?.data || 'Erro ao fazer login', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleSuccess = async (credentialResponse: CredentialResponse) => {
        if (credentialResponse.credential) {
            try {
                setIsLoading(true);
                await loginWithGoogle(credentialResponse.credential);
                toast('Login com Google realizado com sucesso!', 'success');
                navigate('/');
            } catch (error: any) {
                toast(typeof error?.response?.data === 'string' ? error.response.data : 'Erro ao fazer login com Google', 'error');
            } finally {
                setIsLoading(false);
            }
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-dark-bg px-4 relative">
            <Link
                to="/"
                className="absolute top-8 left-8 text-gray-500 hover:text-primary-600 transition-colors flex items-center gap-2 text-sm font-medium"
            >
                ← Voltar para Home
            </Link>
            <div className="w-full max-w-md bg-white dark:bg-dark-surface p-8 rounded-2xl shadow-xl border border-gray-100 dark:border-dark-border">
                <div className="text-center mb-8">
                    <div className="inline-flex items-center justify-center p-3 bg-primary-100 dark:bg-primary-900/30 rounded-xl mb-4 text-primary-600">
                        <Music className="h-8 w-8" />
                    </div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Bem-vindo de volta</h1>
                    <p className="text-gray-500 dark:text-gray-400 mt-2">Entre para acessar suas cifras e playlists</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <Input
                        label="Email"
                        type="email"
                        placeholder="seu@email.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                    <div className="space-y-1">
                        <Input
                            label="Senha"
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                        <div className="flex justify-end">
                            <Link to="/forgot-password" className="text-sm text-primary-600 hover:underline">
                                Esqueceu a senha?
                            </Link>
                        </div>
                    </div>

                    <Button type="submit" className="w-full" size="lg" isLoading={isLoading}>
                        Entrar
                    </Button>
                </form>

                {GOOGLE_ENABLED && (
                    <>
                        <div className="relative my-6">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-gray-200 dark:border-gray-700"></div>
                            </div>
                            <div className="relative flex justify-center text-sm">
                                <span className="px-2 bg-white dark:bg-dark-surface text-gray-500">Ou continue com</span>
                            </div>
                        </div>

                        <div className="flex justify-center">
                            <GoogleLogin
                                onSuccess={handleGoogleSuccess}
                                onError={() => toast('Erro ao conectar com Google', 'error')}
                                useOneTap
                            />
                        </div>
                    </>
                )}

                <div className="mt-6 text-center text-sm text-gray-500">
                    Não tem uma conta?{' '}
                    <Link to="/signup" className="text-primary-600 font-medium hover:underline">
                        Criar conta
                    </Link>
                </div>
            </div>
        </div>
    );
};

export const Signup = () => {
    const navigate = useNavigate();
    const { login, loginWithGoogle } = useStore();
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [name, setName] = useState('');
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [acceptTerms, setAcceptTerms] = useState(false);
    // Honeypot: campo invisível; humanos não preenchem, robôs sim
    const [website, setWebsite] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (password !== confirmPassword) {
            toast('As senhas não coincidem', 'error');
            return;
        }

        if (!acceptTerms) {
            toast('Você precisa aceitar os Termos de Uso e as Diretrizes', 'error');
            return;
        }

        setIsLoading(true);
        try {
            await api.post('/auth/register', { name, username, email, password, acceptTerms, website });
            // Don't login automatically, redirect to success page
            navigate('/registration-success', { state: { email } });
        } catch (error: any) {
            console.error(error);
            const errorMessage = typeof error.response?.data === 'string'
                ? error.response.data
                : error.response?.data?.[0]?.description || 'Erro ao criar conta';
            toast(errorMessage, 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleSuccess = async (credentialResponse: CredentialResponse) => {
        if (credentialResponse.credential) {
            try {
                setIsLoading(true);
                await loginWithGoogle(credentialResponse.credential);
                toast('Conta criada com Google com sucesso!', 'success');
                navigate('/');
            } catch (error) {
                toast('Erro ao criar conta com Google', 'error');
            } finally {
                setIsLoading(false);
            }
        }
    };

    return (
        <div className="min-h-screen flex bg-white dark:bg-dark-bg">
            {/* Left Column - Info */}
            <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary-900 to-secondary-900 relative overflow-hidden items-center justify-center p-12 text-white">
                <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1514320291840-2e0a9bf2a9ae?ixlib=rb-4.0.3&auto=format&fit=crop&w=2070&q=80')] opacity-20 bg-cover bg-center mix-blend-overlay"></div>
                <div className="relative z-10 max-w-lg space-y-8">
                    <div className="inline-flex items-center justify-center p-4 bg-white/10 backdrop-blur-sm rounded-2xl mb-4 border border-white/20">
                        <Music className="h-10 w-10 text-white" />
                    </div>
                    <h1 className="text-4xl font-bold leading-tight">
                        Junte-se à nossa comunidade de músicos.
                    </h1>
                    <div className="space-y-6 text-lg text-primary-100">
                        <div className="flex items-center gap-4">
                            <div className="h-10 w-10 rounded-full bg-white/10 flex items-center justify-center">
                                <span className="font-bold">1</span>
                            </div>
                            <p>Organize suas cifras em um só lugar</p>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="h-10 w-10 rounded-full bg-white/10 flex items-center justify-center">
                                <span className="font-bold">2</span>
                            </div>
                            <p>Crie repertórios para seus shows</p>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="h-10 w-10 rounded-full bg-white/10 flex items-center justify-center">
                                <span className="font-bold">3</span>
                            </div>
                            <p>Acesse o modo performance exclusivo</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Right Column - Form */}
            <div className="w-full lg:w-1/2 flex items-center justify-center p-8 relative">
                {/* Back to Home Button */}
                <Link
                    to="/"
                    className="absolute top-8 left-8 text-gray-500 hover:text-primary-600 transition-colors flex items-center gap-2 text-sm font-medium"
                >
                    ← Voltar para Home
                </Link>

                <div className="w-full max-w-md space-y-8">
                    <div className="text-center lg:text-left">
                        <h2 className="text-3xl font-bold text-gray-900 dark:text-white">Crie sua conta</h2>
                        <p className="text-gray-500 dark:text-gray-400 mt-2">Preencha seus dados para começar</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        <Input
                            label="Nome completo"
                            placeholder="Seu nome"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                            className="h-12"
                        />
                        <Input
                            label="Usuário (@)"
                            placeholder="seu_usuario"
                            value={username}
                            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                            required
                            className="h-12"
                        />
                        <Input
                            label="Email"
                            type="email"
                            placeholder="seu@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            className="h-12"
                        />
                        <Input
                            label="Senha"
                            type="password"
                            placeholder="Mínimo de 8 caracteres"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            className="h-12"
                        />
                        <Input
                            label="Confirmar senha"
                            type="password"
                            placeholder="••••••••"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            className="h-12"
                        />
                        {/* Honeypot anti-bot: fora da tela, ignorado por leitores de tela */}
                        <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
                            <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
                        </div>

                        <label className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-300">
                            <input type="checkbox" className="mt-1" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} required />
                            <span>
                                Li e aceito os <Link to="/politicas/termos" target="_blank" className="text-primary-600 hover:underline">Termos de Uso</Link>, a{" "}
                                <Link to="/politicas/privacidade" target="_blank" className="text-primary-600 hover:underline">Política de Privacidade</Link> e as{" "}
                                <Link to="/politicas/diretrizes" target="_blank" className="text-primary-600 hover:underline">Diretrizes da Comunidade</Link>.
                            </span>
                        </label>


                        <Button type="submit" className="w-full h-12 text-lg" size="lg" isLoading={isLoading}>
                            Criar conta
                        </Button>
                    </form>

                    {GOOGLE_ENABLED && (
                        <>
                            <div className="relative my-6">
                                <div className="absolute inset-0 flex items-center">
                                    <div className="w-full border-t border-gray-200 dark:border-gray-700"></div>
                                </div>
                                <div className="relative flex justify-center text-sm">
                                    <span className="px-2 bg-white dark:bg-dark-bg text-gray-500">Ou continue com</span>
                                </div>
                            </div>

                            <div className="flex justify-center">
                                <GoogleLogin
                                    onSuccess={handleGoogleSuccess}
                                    onError={() => toast('Erro ao conectar com Google', 'error')}
                                    useOneTap
                                />
                            </div>
                            <p className="text-xs text-center text-gray-500">
                                Ao continuar com o Google, você concorda com os <Link to="/politicas/termos" className="underline">Termos</Link> e as <Link to="/politicas/diretrizes" className="underline">Diretrizes</Link>.
                            </p>
                        </>
                    )}

                    <div className="text-center text-sm text-gray-500">
                        Já tem uma conta?{' '}
                        <Link to="/login" className="text-primary-600 font-medium hover:underline">
                            Entrar
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
};
