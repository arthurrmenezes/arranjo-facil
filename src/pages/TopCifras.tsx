import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flame, Trophy } from 'lucide-react';
import api from '../services/api';
import type { Cifra } from '../types';
import { Layout } from '../components/layout/Layout';
import { KeyChip } from '../components/ui/KeyChip';
import { CATEGORIES } from '../lib/constants';
import { cn } from '../lib/utils';

/** Cores do pódio: ouro, prata e bronze. */
const PODIUM = ['text-amber-500 dark:text-amber-400', 'text-slate-400 dark:text-slate-300', 'text-orange-700 dark:text-orange-500'];

const TABS = [
    { id: 'alta', label: 'Em alta', icon: Flame, period: 'trending', hint: 'Mais vistas recentemente' },
    { id: 'todos', label: 'Todos os tempos', icon: Trophy, period: 'all', hint: 'Total de visualizações desde a publicação' },
] as const;

export const TopCifras = () => {
    const [params, setParams] = useSearchParams();
    const tab = TABS.find(t => t.id === params.get('periodo')) ?? TABS[0];
    const [category, setCategory] = useState('Todas');
    const [items, setItems] = useState<Cifra[] | null>(null);

    useEffect(() => {
        let alive = true;
        setItems(null);
        api.get<Cifra[]>('/musics/top', { params: { period: tab.period, category: category === 'Todas' ? undefined : category, limit: 100 } })
            .then(r => alive && setItems(r.data))
            .catch(() => alive && setItems([]));
        return () => { alive = false; };
    }, [tab.period, category]);

    return (
        <Layout>
            <div className="max-w-5xl mx-auto space-y-6">
                <div>
                    <p className="eyebrow">Ranking da comunidade</p>
                    <h1 className="text-3xl md:text-4xl font-extrabold mt-1">Top 100 Cifras</h1>
                </div>

                {/* Abas */}
                <div className="flex gap-2" role="tablist">
                    {TABS.map(t => (
                        <button
                            key={t.id}
                            role="tab"
                            aria-selected={tab.id === t.id}
                            onClick={() => setParams(t.id === 'alta' ? {} : { periodo: t.id }, { replace: true })}
                            className={cn(
                                'inline-flex items-center gap-2 px-4 h-10 rounded-full text-sm font-semibold transition-colors',
                                tab.id === t.id
                                    ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                                    : 'bg-white/80 border border-gray-200 text-gray-600 hover:bg-gray-50 dark:bg-white/5 dark:border-dark-border dark:text-gray-300'
                            )}
                        >
                            <t.icon className="h-4 w-4" /> {t.label}
                        </button>
                    ))}
                </div>

                {/* Categorias */}
                <div className="scroll-row !pb-1">
                    {['Todas', ...CATEGORIES].map(c => (
                        <button
                            key={c}
                            onClick={() => setCategory(c)}
                            className={cn(
                                'shrink-0 px-3 h-8 rounded-full text-xs font-medium border transition-colors',
                                category === c
                                    ? 'bg-primary-600 border-primary-600 text-white'
                                    : 'border-gray-200 text-gray-600 hover:border-primary-300 dark:border-dark-border dark:text-gray-300'
                            )}
                        >
                            {c}
                        </button>
                    ))}
                </div>

                <p className="text-sm text-gray-500">{tab.hint}</p>

                <ol className="surface divide-y divide-gray-100 dark:divide-dark-border overflow-hidden">
                    {items === null && Array.from({ length: 8 }).map((_, i) => (
                        <li key={i} className="p-4"><div className="h-10 rounded-xl bg-gray-200/60 dark:bg-white/5 animate-pulse" /></li>
                    ))}
                    {items?.length === 0 && <li className="p-10 text-center text-gray-500">Nenhuma cifra nesta categoria ainda.</li>}
                    {items?.map((cifra, index) => (
                        <li key={cifra.id}>
                            <Link to={`/cifras/${cifra.id}`} className="group flex items-center gap-4 px-4 py-3.5 hover:bg-primary-50/60 dark:hover:bg-white/5 transition-colors">
                                <span className={cn('font-display text-2xl font-bold w-9 text-center tabular-nums shrink-0', PODIUM[index] ?? 'text-gray-300 dark:text-gray-600')}>
                                    {index + 1}
                                </span>
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold truncate group-hover:text-primary-700 dark:group-hover:text-primary-300">{cifra.title}</p>
                                    <p className="text-sm text-gray-500 truncate">{cifra.artist} · {cifra.category}</p>
                                </div>
                                {tab.period === 'all' && (
                                    <span className="hidden sm:block text-xs text-gray-400 tabular-nums shrink-0">{cifra.views.toLocaleString('pt-BR')} visualizações</span>
                                )}
                                <KeyChip value={cifra.originalKey} />
                            </Link>
                        </li>
                    ))}
                </ol>
            </div>
        </Layout>
    );
};
