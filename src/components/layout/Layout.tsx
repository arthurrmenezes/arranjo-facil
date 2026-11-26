import React from 'react';
import { Link } from 'react-router-dom';
import { Header } from './Header';
import { ToastProvider } from '../ui/Toast';

interface LayoutProps {
    children: React.ReactNode;
}

export const Layout = ({ children }: LayoutProps) => {
    return (
        <ToastProvider>
            <div className="min-h-screen bg-gray-50 dark:bg-dark-bg flex flex-col font-sans text-gray-900 dark:text-gray-100 transition-colors duration-200">
                <Header />
                <main className="flex-1 container mx-auto px-4 py-8">
                    {children}
                </main>
                <footer className="bg-white border-t border-gray-100 dark:bg-dark-surface dark:border-dark-border py-8 mt-auto">
                    <div className="container mx-auto px-4 text-center text-gray-500 dark:text-gray-400 text-sm">
                        <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1 mb-3">
                            <Link to="/politicas/diretrizes" className="hover:text-primary-600">Diretrizes da Comunidade</Link>
                            <Link to="/politicas/termos" className="hover:text-primary-600">Termos de Uso</Link>
                            <Link to="/politicas/privacidade" className="hover:text-primary-600">Privacidade</Link>
                        </nav>
                        © {new Date().getFullYear()} Arranjo Fácil. Todos os direitos reservados.
                    </div>
                </footer>
            </div>
        </ToastProvider>
    );
};
