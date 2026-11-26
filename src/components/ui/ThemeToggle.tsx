import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { cn } from '../../lib/utils';

type Theme = 'dark' | 'light';

const readTheme = (): Theme =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light';

/** Alterna entre tema escuro (padrão) e claro. A escolha fica salva no navegador. */
export const ThemeToggle = ({ className, withLabel = false }: { className?: string; withLabel?: boolean }) => {
    const [theme, setTheme] = useState<Theme>(readTheme);

    useEffect(() => {
        document.documentElement.classList.toggle('dark', theme === 'dark');
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#09090b' : '#fafaf9');
        try { localStorage.setItem('theme', theme); } catch { /* sem storage */ }
    }, [theme]);

    const next = theme === 'dark' ? 'light' : 'dark';
    const label = next === 'light' ? 'Usar tema claro' : 'Usar tema escuro';

    return (
        <button
            type="button"
            onClick={() => setTheme(next)}
            aria-label={label}
            title={label}
            className={cn(
                'inline-flex items-center justify-center gap-2 rounded-full transition-colors',
                withLabel ? 'h-11 px-4 w-full justify-start' : 'h-10 w-10',
                'text-gray-600 hover:bg-black/[0.05] dark:text-gray-300 dark:hover:bg-white/10',
                className
            )}
        >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            {withLabel && <span className="text-sm font-medium">{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span>}
        </button>
    );
};
