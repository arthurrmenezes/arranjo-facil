import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Menu, Music, User as UserIcon, LogOut, Settings, ListMusic, FileText, Shield } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Avatar } from '../ui/Avatar';
import { useStore } from '../../store/useStore';
import { Drawer } from './Drawer';

export const Header = () => {
    const navigate = useNavigate();
    const { currentUser, isAuthenticated, logout } = useStore();
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);

    const handleSearch = (e: FormEvent) => {
        e.preventDefault();
        if (searchQuery.trim()) {
            navigate(`/search?q=${encodeURIComponent(searchQuery)}`);
        }
    };

    return (
        <>
            <header className="sticky top-0 z-40 w-full bg-white/80 backdrop-blur-md border-b border-gray-100 dark:bg-dark-bg/80 dark:border-dark-border transition-all duration-200">
                <div className="container mx-auto px-4 h-16 flex items-center justify-between gap-4 relative">
                    {/* Logo */}
                    <Link to="/" className="flex items-center gap-2 flex-shrink-0">
                        <div className="bg-primary-600 text-white p-1.5 rounded-lg">
                            <Music className="h-6 w-6" />
                        </div>
                        <span className="text-xl font-bold bg-gradient-to-r from-primary-600 to-primary-400 bg-clip-text text-transparent hidden sm:block">
                            Arranjo Fácil
                        </span>
                    </Link>

                    {/* Desktop Search - Centered */}
                    <div className="hidden md:flex absolute left-0 w-full justify-center pointer-events-none">
                        <form onSubmit={handleSearch} className="w-[30%] max-w-4xl relative pointer-events-auto">
                            <Input
                                placeholder="Buscar músicas, perfis, playlists"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="bg-gray-50 border-transparent focus:bg-white transition-all pr-16 h-11 text-base"
                            />
                            <button
                                type="submit"
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2.5 bg-primary-600 text-white hover:bg-primary-700 rounded-lg transition-all shadow-sm hover:shadow-md"
                            >
                                <Search className="h-5 w-5" />
                            </button>
                        </form>
                    </div>
                    {/* Desktop Nav */}
                    <nav className="hidden md:flex items-center gap-6">
                        <Link to="/cifras" className="text-sm font-medium text-gray-600 hover:text-primary-600 dark:text-gray-300 dark:hover:text-primary-400 transition-colors">
                            Cifras
                        </Link>
                        <Link to="/playlists" className="text-sm font-medium text-gray-600 hover:text-primary-600 dark:text-gray-300 dark:hover:text-primary-400 transition-colors">
                            Playlists
                        </Link>

                        <div className="h-6 w-px bg-gray-200 dark:bg-gray-700 mx-2" />

                        {isAuthenticated && currentUser ? (
                            <div className="relative">
                                <button
                                    onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                                    className="flex items-center gap-2 focus:outline-none"
                                >
                                    <Avatar src={currentUser.avatar} alt={currentUser.name} size="sm" />
                                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200 max-w-[100px] truncate">
                                        {currentUser.name.split(' ')[0]}
                                    </span>
                                </button>

                                {/* Dropdown Menu */}
                                {isProfileMenuOpen && (
                                    <>
                                        <div
                                            className="fixed inset-0 z-40"
                                            onClick={() => setIsProfileMenuOpen(false)}
                                        />
                                        <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-gray-100 py-2 z-50 dark:bg-dark-surface dark:border-dark-border animate-fade-in">
                                            <div className="px-4 py-2 border-b border-gray-100 dark:border-dark-border mb-2">
                                                <p className="text-sm font-medium text-gray-900 dark:text-white">{currentUser.name}</p>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{currentUser.email}</p>
                                            </div>

                                            <Link
                                                to="/profile"
                                                className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5"
                                                onClick={() => setIsProfileMenuOpen(false)}
                                            >
                                                <UserIcon className="h-4 w-4" /> Perfil
                                            </Link>
                                            <Link
                                                to="/cifras"
                                                className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5"
                                                onClick={() => setIsProfileMenuOpen(false)}
                                            >
                                                <FileText className="h-4 w-4" /> Minhas Cifras
                                            </Link>
                                            <Link
                                                to="/playlists"
                                                className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5"
                                                onClick={() => setIsProfileMenuOpen(false)}
                                            >
                                                <ListMusic className="h-4 w-4" /> Minhas Playlists
                                            </Link>
                                            <Link
                                                to="/settings"
                                                className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5"
                                                onClick={() => setIsProfileMenuOpen(false)}
                                            >
                                                <Settings className="h-4 w-4" /> Configurações
                                            </Link>
                                            {currentUser?.role === 'admin' && (
                                                <Link
                                                    to="/admin"
                                                    className="flex items-center gap-2 px-4 py-2 text-sm text-primary-700 hover:bg-gray-50 dark:text-primary-300 dark:hover:bg-white/5"
                                                    onClick={() => setIsProfileMenuOpen(false)}
                                                >
                                                    <Shield className="h-4 w-4" /> Painel Admin
                                                </Link>
                                            )}

                                            <div className="border-t border-gray-100 dark:border-dark-border mt-2 pt-2">
                                                <button
                                                    onClick={() => {
                                                        logout();
                                                        setIsProfileMenuOpen(false);
                                                        navigate('/');
                                                    }}
                                                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 text-left"
                                                >
                                                    <LogOut className="h-4 w-4" /> Sair
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>
                        ) : (
                            <div className="flex items-center gap-3">
                                <Link to="/login">
                                    <Button variant="ghost" size="sm">Entrar</Button>
                                </Link>
                                <Link to="/signup">
                                    <Button variant="primary" size="sm">Criar conta</Button>
                                </Link>
                            </div>
                        )}
                    </nav>

                    {/* Mobile Menu Button */}
                    <button
                        className="md:hidden p-2 text-gray-600 hover:bg-gray-100 rounded-lg dark:text-gray-300 dark:hover:bg-gray-800"
                        onClick={() => setIsDrawerOpen(true)}
                    >
                        <Menu className="h-6 w-6" />
                    </button>
                </div>
            </header>

            <Drawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
        </>
    );
};
