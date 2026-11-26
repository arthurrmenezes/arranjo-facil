import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { cn } from '../../lib/utils';

export const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export const PageHeader = ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) => (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            {subtitle && <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="flex gap-2 flex-wrap">{actions}</div>}
    </div>
);

/** Campo de busca com debounce de 350ms. */
export const SearchBox = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) => {
    const [local, setLocal] = useState(value);
    useEffect(() => setLocal(value), [value]);
    useEffect(() => {
        if (local === value) return;
        const t = setTimeout(() => onChange(local), 350);
        return () => clearTimeout(t);
    }, [local]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                placeholder={placeholder ?? 'Buscar...'}
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-gray-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border"
            />
        </div>
    );
};

export const Select = ({ value, onChange, options, className }: {
    value: string;
    onChange: (v: string) => void;
    options: { value: string; label: string }[];
    className?: string;
}) => (
    <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn('h-10 px-3 rounded-lg border border-gray-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border', className)}
    >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
);

export const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <label className="block space-y-1">
        <span className="block text-sm font-medium text-gray-700 dark:text-gray-300">{label}</span>
        {children}
    </label>
);

export const inputClass = 'w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border dark:text-white';

export const Pagination = ({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) => {
    const pages = Math.max(1, Math.ceil(total / limit));
    const from = total === 0 ? 0 : (page - 1) * limit + 1;
    const to = Math.min(total, page * limit);
    return (
        <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-gray-100 dark:border-dark-border text-sm text-gray-500">
            <span>{from}–{to} de {total}</span>
            <div className="flex items-center gap-1">
                <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-40 dark:hover:bg-white/5" aria-label="Anterior">
                    <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2">{page} / {pages}</span>
                <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-40 dark:hover:bg-white/5" aria-label="Próxima">
                    <ChevronRight className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
};

export const Panel = ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={cn('bg-white dark:bg-dark-surface rounded-xl border border-gray-100 dark:border-dark-border overflow-hidden', className)}>
        {children}
    </div>
);

export const Th = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
    <th className={cn('px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400', className)}>{children}</th>
);

export const Td = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
    <td className={cn('px-4 py-3 align-middle', className)}>{children}</td>
);

export const EmptyRow = ({ cols, loading }: { cols: number; loading: boolean }) => (
    <tr><td colSpan={cols} className="px-4 py-12 text-center text-gray-500">{loading ? 'Carregando...' : 'Nenhum resultado encontrado.'}</td></tr>
);

export const Pill = ({ children, tone = 'gray' }: { children: React.ReactNode; tone?: 'gray' | 'green' | 'red' | 'yellow' | 'blue' }) => {
    const tones = {
        gray: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300',
        green: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
        red: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
        yellow: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
        blue: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    };
    return <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap', tones[tone])}>{children}</span>;
};

/** Estado de listagem paginada sincronizado com um fetcher. */
export function usePagedList<T, F extends Record<string, string>>(
    fetcher: (q: Record<string, string | number>) => Promise<{ items: T[]; total: number }>,
    initialFilters: F,
    limit = 20,
) {
    const [filters, setFilters] = useState<F>(initialFilters);
    const [page, setPage] = useState(1);
    const [items, setItems] = useState<T[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [nonce, setNonce] = useState(0);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        fetcher({ ...filters, page, limit })
            .then(r => { if (alive) { setItems(r.items); setTotal(r.total); } })
            .catch(() => { if (alive) { setItems([]); setTotal(0); } })
            .finally(() => alive && setLoading(false));
        return () => { alive = false; };
    }, [filters, page, nonce]); // eslint-disable-line react-hooks/exhaustive-deps

    const setFilter = (key: keyof F, value: string) => { setFilters(f => ({ ...f, [key]: value })); setPage(1); };
    const reload = () => setNonce(n => n + 1);

    return { filters, setFilter, page, setPage, items, setItems, total, loading, limit, reload };
}
