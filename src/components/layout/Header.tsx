import { useState, type FormEvent } from 'react';
import { useEscape } from '../../lib/useEscape';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Search, Menu, Music, User as UserIcon, LogOut, Settings, ListMusic, FileText, Shield, Plus } from 'lucide-react';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';
import { Avatar } from '../ui/Avatar';
import { useStore } from '../../store/useStore';
import { Drawer } from './Drawer';
import { ThemeToggle } from '../ui/ThemeToggle';
import { hasSessionToken } from '../../lib/session';

export const Header = () => {
    const navigate = useNavigate();
    const { currentUser, isAuthenticated, isAuthChecking, logout } = useStore();
    // Tem sessão neste aparelho e a API ainda está conferindo: não mostra "Entrar" para quem está logado
    const sessionPending = isAuthChecking && !isAuthenticated && hasSessionToken();
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
    useEscape(isProfileMenuOpen, () => setIsProfileMenuOpen(false));

    const handleSearch = (e: FormEvent) => {
        e.preventDefault();
        if (searchQuery.trim()) {
            navigate(`/search?q=${encodeURIComponent(searchQuery)}`);
        }
    };

    return (
        <>
            {/* Cabeçalho flutuante em formato de pílula, com fundo desfocado */}
            <header className="sticky top-0 z-40 w-full pt-3 px-3 md:px-4">
                <div className="container mx-auto h-14 md:h-16 flex items-center gap-4 lg:gap-6 px-3 md:px-4 rounded-full border border-black/[0.06] bg-white/80 backdrop-blur-xl shadow-[0_8px_30px_-12px_rgba(15,20,18,0.18)] dark:bg-dark-surface/80 dark:border-white/10">
                    {/* Logo */}
                    <Link to="/" className="flex items-center gap-2 flex-shrink-0 group pl-1">
                        <div className="bg-[#0f1412] dark:bg-white text-white dark:text-[#0f1412] p-1.5 rounded-full group-hover:rotate-[-8deg] transition-transform">
                            <Music className="h-4 w-4" />
                        </div>
                        <span className="font-display text-lg font-black tracking-[-0.04em] text-[#0f1412] dark:text-white hidden sm:block">
                            arranjo<span className="text-primary-600 dark:text-primary-400">fácil</span>
                        </span>
                    </Link>

                    {/* Desktop Nav */}
                    <nav className="hidden md:flex items-center gap-1 ml-2">
                        {[
                            { to: '/cifras', label: 'Cifras' },
                            { to: '/playlists', label: 'Repertórios' },
                            { to: '/cifras/top', label: 'Em alta' },
                        ].map(item => (
                            <NavLink
                                key={item.to}
                                to={item.to}
                                end
                                className={({ isActive }) => cn(
                                    'px-3 py-1.5 rounded-full text-sm font-medium transition-colors',
                                    isActive
                                        ? 'bg-[#0f1412] text-white dark:bg-white dark:text-[#0f1412]'
                                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5 dark:hover:text-white'
                                )}
                            >
                                {item.label}
                            </NavLink>
                        ))}
                    </nav>

                    {/* Busca */}
                    <form onSubmit={handleSearch} className="hidden md:block flex-1 max-w-md ml-auto relative">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                        <input
                            placeholder="Buscar músicas, artistas, trechos da letra, perfis..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-10 pl-10 pr-4 rounded-full bg-black/[0.04] border border-transparent text-sm placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-primary-300 focus:ring-4 focus:ring-primary-500/10 transition-all dark:bg-white/5 dark:text-white dark:focus:bg-dark-surface"
                        />
                    </form>

                    <nav className="hidden md:flex items-center gap-3 flex-shrink-0">
                        <ThemeToggle />
                        {isAuthenticated && (
                            <Link to="/cifras/new">
                                <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} className="rounded-full h-10 px-4 bg-none bg-[#0f1412] hover:bg-black text-white dark:bg-white dark:text-[#0f1412]">Nova cifra</Button>
                            </Link>
                        )}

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
                        ) : sessionPending ? (
                            <div className="h-10 w-28 rounded-full bg-gray-100 dark:bg-white/5 animate-pulse" aria-label="Carregando sua conta" />
                        ) : (
                            <div className="flex items-center gap-3">
                                <Link to="/login">
                                    <Button variant="ghost" size="sm" className="rounded-full h-10">Entrar</Button>
                                </Link>
                                <Link to="/signup">
                                    <Button size="sm" className="rounded-full h-10 px-5 bg-none bg-[#0f1412] hover:bg-black text-white">Começar grátis</Button>
                                </Link>
                            </div>
                        )}
                    </nav>

                    <ThemeToggle className="md:hidden ml-auto" />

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
