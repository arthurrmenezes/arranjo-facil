import { useState } from 'react';
import { useEscape } from '../../lib/useEscape';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { LayoutDashboard, Users, FileText, ListMusic, ArrowLeft, Menu, X, Shield, Flag, History, BookOpen } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useStore } from '../../store/useStore';
import { Avatar } from '../../components/ui/Avatar';

const NAV = [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/users', label: 'Usuários', icon: Users },
    { to: '/admin/musics', label: 'Cifras', icon: FileText },
    { to: '/admin/playlists', label: 'Playlists', icon: ListMusic },
    { to: '/admin/reports', label: 'Denúncias', icon: Flag },
    { to: '/admin/logs', label: 'Histórico', icon: History },
    { to: '/politicas/diretrizes', label: 'Diretrizes (público)', icon: BookOpen },
];

export const AdminLayout = () => {
    const { currentUser } = useStore();
    const [open, setOpen] = useState(false);
    useEscape(open, () => setOpen(false));

    const nav = (
        <nav className="space-y-1 p-3">
            {NAV.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                    key={to}
                    to={to}
                    end={end}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) => cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                        isActive
                            ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                            : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5'
                    )}
                >
                    <Icon className="h-5 w-5" /> {label}
                </NavLink>
            ))}
            <div className="my-3 border-t border-gray-100 dark:border-dark-border" />
            <Link to="/" className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5">
                <ArrowLeft className="h-5 w-5" /> Voltar ao site
            </Link>
        </nav>
    );

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-dark-bg text-gray-900 dark:text-gray-100 flex">
            {/* Sidebar desktop */}
            <aside className="hidden md:flex w-60 flex-col bg-white dark:bg-dark-surface border-r border-gray-100 dark:border-dark-border sticky top-0 h-screen">
                <div className="h-16 flex items-center gap-2 px-5 border-b border-gray-100 dark:border-dark-border">
                    <Shield className="h-5 w-5 text-primary-600" />
                    <span className="font-bold">Painel Admin</span>
                </div>
                <div className="flex-1 overflow-y-auto">{nav}</div>
                {currentUser && (
                    <div className="p-4 border-t border-gray-100 dark:border-dark-border flex items-center gap-3">
                        <Avatar src={currentUser.avatar} alt={currentUser.name} size="sm" />
                        <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{currentUser.name}</p>
                            <p className="text-xs text-gray-500 truncate">{currentUser.email}</p>
                        </div>
                    </div>
                )}
            </aside>

            {/* Drawer mobile */}
            {open && (
                <div className="fixed inset-0 z-50 md:hidden">
                    <div className="fixed inset-0 bg-black/50" onClick={() => setOpen(false)} />
                    <aside className="fixed inset-y-0 left-0 w-64 bg-white dark:bg-dark-surface shadow-xl">
                        <div className="h-14 flex items-center justify-between px-4 border-b border-gray-100 dark:border-dark-border">
                            <span className="font-bold flex items-center gap-2"><Shield className="h-5 w-5 text-primary-600" /> Admin</span>
                            <button onClick={() => setOpen(false)} className="p-2"><X className="h-5 w-5" /></button>
                        </div>
                        {nav}
                    </aside>
                </div>
            )}

            <div className="flex-1 min-w-0 flex flex-col">
                <header className="md:hidden h-14 flex items-center gap-3 px-4 bg-white dark:bg-dark-surface border-b border-gray-100 dark:border-dark-border sticky top-0 z-30">
                    <button onClick={() => setOpen(true)} className="p-2 -ml-2"><Menu className="h-5 w-5" /></button>
                    <span className="font-bold">Painel Admin</span>
                </header>
                <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">
                    <Outlet />
                </main>
            </div>
        </div>
    );
};
