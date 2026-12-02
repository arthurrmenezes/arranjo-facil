import React from 'react';
import { Link } from 'react-router-dom';
import { Music } from 'lucide-react';
import { Header } from './Header';
import { ToastProvider } from '../ui/Toast';
import { InstallBanner, OfflineBar } from '../pwa/InstallApp';

interface LayoutProps {
    children: React.ReactNode;
}

export const Layout = ({ children }: LayoutProps) => {
    return (
        <ToastProvider>
            {/* Fundo transparente: deixa aparecer o gradiente suave do body */}
            <div className="min-h-screen flex flex-col font-sans text-gray-900 dark:text-gray-100 transition-colors duration-200">
                <OfflineBar />
                <Header />
                <main className="flex-1 container mx-auto px-4 py-8 animate-fade-in">
                    {children}
                </main>
                <footer className="mt-16 border-t border-gray-200/70 dark:border-dark-border bg-white/60 dark:bg-dark-surface/60 backdrop-blur">
                    <div className="container mx-auto px-4 py-10 grid gap-8 sm:grid-cols-3 text-sm">
                        <div className="space-y-2">
                            <Link to="/" className="inline-flex items-center gap-2">
                                <span className="bg-gradient-to-br from-primary-500 to-primary-700 text-white p-1 rounded-lg"><Music className="h-4 w-4" /></span>
                                <span className="font-display font-bold text-gray-900 dark:text-white">Arranjo<span className="text-primary-600">Fácil</span></span>
                            </Link>
                            <p className="text-gray-500 dark:text-gray-400 max-w-xs">Suas cifras e repertórios na palma da mão, no tom certo.</p>
                        </div>
                        <nav className="space-y-2">
                            <p className="font-semibold text-gray-900 dark:text-white">Explorar</p>
                            <Link to="/cifras/top" className="block text-gray-500 hover:text-primary-600 dark:text-gray-400">Cifras em alta</Link>
                            <Link to="/playlists/top" className="block text-gray-500 hover:text-primary-600 dark:text-gray-400">Repertórios populares</Link>
                            <Link to="/search" className="block text-gray-500 hover:text-primary-600 dark:text-gray-400">Buscar</Link>
                        </nav>
                        <nav className="space-y-2">
                            <p className="font-semibold text-gray-900 dark:text-white">Comunidade</p>
                            <Link to="/politicas/diretrizes" className="block text-gray-500 hover:text-primary-600 dark:text-gray-400">Diretrizes da Comunidade</Link>
                            <Link to="/politicas/termos" className="block text-gray-500 hover:text-primary-600 dark:text-gray-400">Termos de Uso</Link>
                            <Link to="/politicas/privacidade" className="block text-gray-500 hover:text-primary-600 dark:text-gray-400">Privacidade</Link>
                        </nav>
                    </div>
                    <div className="border-t border-gray-200/70 dark:border-dark-border py-4 text-center text-xs text-gray-400">
                        © {new Date().getFullYear()} Arranjo Fácil
                    </div>
                </footer>
                <InstallBanner />
            </div>
        </ToastProvider>
    );
};
