import { Link, useNavigate } from 'react-router-dom';
import { X, Home, Search, ListMusic, FileText, User, Settings, LogOut, Music, Shield } from 'lucide-react';
import { useStore } from '../../store/useStore';
import { Button } from '../ui/Button';
import { Avatar } from '../ui/Avatar';
import { ThemeToggle } from '../ui/ThemeToggle';
import { useEscape } from '../../lib/useEscape';
import { InstallButton } from '../pwa/InstallApp';

interface MobileDrawerProps {
    isOpen: boolean;
    onClose: () => void;
}

export const Drawer = ({ isOpen, onClose }: MobileDrawerProps) => {
    const navigate = useNavigate();
    const { currentUser, isAuthenticated, logout } = useStore();
    useEscape(isOpen, onClose);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 md:hidden">
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-black/50 backdrop-blur-sm animate-fade-in"
                onClick={onClose}
            />

            {/* Drawer */}
            <div className="fixed inset-y-0 right-0 w-[80%] max-w-sm bg-white dark:bg-dark-surface shadow-2xl animate-slide-left flex flex-col">
                <div className="p-4 border-b border-gray-100 dark:border-dark-border flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="bg-primary-600 text-white p-1 rounded-md">
                            <Music className="h-5 w-5" />
                        </div>
                        <span className="font-bold text-gray-900 dark:text-white">Cifra</span>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg dark:text-gray-400 dark:hover:bg-gray-800"
                    >
                        <X className="h-6 w-6" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto py-4">
                    {isAuthenticated && currentUser && (
                        <div className="px-4 mb-6">
                            <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-white/5 rounded-xl">
                                <Avatar src={currentUser.avatar} alt={currentUser.name} />
                                <div className="flex-1 min-w-0">
                                    <p className="font-medium text-gray-900 dark:text-white truncate">{currentUser.name}</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{currentUser.email}</p>
                                </div>
                            </div>
                        </div>
                    )}

                    <nav className="px-2 space-y-1">
                        <Link
                            to="/"
                            className="flex items-center gap-3 px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg dark:text-gray-300 dark:hover:bg-white/5"
                            onClick={onClose}
                        >
                            <Home className="h-5 w-5" /> Início
                        </Link>
                        <Link
                            to="/search"
                            className="flex items-center gap-3 px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg dark:text-gray-300 dark:hover:bg-white/5"
                            onClick={onClose}
                        >
                            <Search className="h-5 w-5" /> Buscar
                        </Link>
                        <Link
                            to="/cifras"
                            className="flex items-center gap-3 px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg dark:text-gray-300 dark:hover:bg-white/5"
                            onClick={onClose}
                        >
                            <FileText className="h-5 w-5" /> Cifras
                        </Link>
                        <Link
                            to="/playlists"
                            className="flex items-center gap-3 px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg dark:text-gray-300 dark:hover:bg-white/5"
                            onClick={onClose}
                        >
                            <ListMusic className="h-5 w-5" /> Playlists
                        </Link>
                        <ThemeToggle withLabel className="px-4 rounded-lg" />
                        <InstallButton className="w-full flex items-center gap-3 px-4 py-3 text-primary-700 hover:bg-gray-50 rounded-lg dark:text-primary-300 dark:hover:bg-white/5" />


                        <div className="my-4 border-t border-gray-100 dark:border-dark-border" />

                        {isAuthenticated ? (
                            <>
                                <Link
                                    to="/profile"
                                    className="flex items-center gap-3 px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg dark:text-gray-300 dark:hover:bg-white/5"
                                    onClick={onClose}
                                >
                                    <User className="h-5 w-5" /> Meu Perfil
                                </Link>
                                <Link
                                    to="/settings"
                                    className="flex items-center gap-3 px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg dark:text-gray-300 dark:hover:bg-white/5"
                                    onClick={onClose}
                                >
                                    <Settings className="h-5 w-5" /> Configurações
                                </Link>
                                {currentUser?.role === 'admin' && (
                                    <Link
                                        to="/admin"
                                        className="flex items-center gap-3 px-4 py-3 text-primary-700 hover:bg-gray-50 rounded-lg dark:text-primary-300 dark:hover:bg-white/5"
                                        onClick={onClose}
                                    >
                                        <Shield className="h-5 w-5" /> Painel Admin
                                    </Link>
                                )}
                                <button
                                    onClick={() => {
                                        logout();
                                        onClose();
                                        navigate('/');
                                    }}
                                    className="w-full flex items-center gap-3 px-4 py-3 text-red-600 hover:bg-red-50 rounded-lg dark:hover:bg-red-900/20"
                                >
                                    <LogOut className="h-5 w-5" /> Sair
                                </button>
                            </>
                        ) : (
                            <div className="px-4 space-y-3 mt-4">
                                <Link to="/login" onClick={onClose} className="block w-full">
                                    <Button variant="secondary" className="w-full justify-center">Entrar</Button>
                                </Link>
                                <Link to="/signup" onClick={onClose} className="block w-full">
                                    <Button variant="primary" className="w-full justify-center">Criar conta</Button>
                                </Link>
                            </div>
                        )}
                    </nav>
                </div>
            </div>
        </div>
    );
};
