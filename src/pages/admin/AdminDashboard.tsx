import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Plus, TrendingUp, TrendingDown, Minus, Flag, EyeOff, Ban, Info } from 'lucide-react';
import { adminApi, type AdminMetrics, type AdminStats, type DailyPoint, type PeriodCompare, type RankItem } from '../../services/adminApi';
import { PageHeader, Panel, formatDate } from './adminUi';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/utils';

const fmt = (n: number) => n.toLocaleString('pt-BR');
const pct = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 100));

/** Tile com valor do período e variação contra o período anterior. */
const Kpi = ({ label, data, hint }: { label: string; data: PeriodCompare; hint?: string }) => {
    const diff = data.previous === 0 ? (data.current > 0 ? 100 : 0) : Math.round(((data.current - data.previous) / data.previous) * 100);
    const Icon = diff > 0 ? TrendingUp : diff < 0 ? TrendingDown : Minus;
    return (
        <Panel className="p-4">
            <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
            <p className="text-3xl font-bold mt-1 tabular-nums">{fmt(data.current)}</p>
            <p className={cn('text-xs mt-1 flex items-center gap-1',
                diff > 0 ? 'text-green-700 dark:text-green-400' : diff < 0 ? 'text-red-700 dark:text-red-400' : 'text-gray-500')}>
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {diff > 0 ? '+' : ''}{diff}% vs. período anterior ({fmt(data.previous)})
            </p>
            {hint && <p className="text-xs text-gray-400 mt-1">{hint}</p>}
        </Panel>
    );
};

/** Gráfico de colunas diário, série única, com tooltip ao passar o mouse. */
const DailyBars = ({ title, series, field, total }: { title: string; series: DailyPoint[]; field: keyof Omit<DailyPoint, 'date'>; total?: string }) => {
    const [hover, setHover] = useState<number | null>(null);
    const values = series.map(p => p[field]);
    const max = Math.max(1, ...values);
    const sum = values.reduce((a, b) => a + b, 0);
    const label = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const h = hover != null ? series[hover] : null;

    return (
        <Panel className="p-5">
            <div className="flex items-baseline justify-between mb-3">
                <h3 className="font-semibold">{title}</h3>
                <span className="text-sm text-gray-500 tabular-nums">{h ? `${label(h.date)}: ${fmt(h[field])}` : total ?? `Total: ${fmt(sum)}`}</span>
            </div>
            <div className="relative h-32 flex items-end gap-[2px] border-b border-gray-200 dark:border-dark-border" onMouseLeave={() => setHover(null)}>
                {/* linha de referência no máximo */}
                <div className="absolute inset-x-0 top-0 border-t border-dashed border-gray-100 dark:border-white/10" />
                <span className="absolute -top-1 right-0 -translate-y-full text-[10px] text-gray-400 tabular-nums">{fmt(max)}</span>
                {values.map((v, i) => (
                    <div
                        key={i}
                        className="flex-1 h-full flex items-end cursor-crosshair"
                        onMouseEnter={() => setHover(i)}
                        title={`${label(series[i].date)}: ${fmt(v)}`}
                    >
                        <div
                            className={cn('w-full rounded-t-[3px] transition-colors', hover === i ? 'bg-primary-700 dark:bg-primary-300' : 'bg-primary-500 dark:bg-primary-400')}
                            style={{ height: v === 0 ? 0 : `max(2px, ${(v / max) * 100}%)` }}
                        />
                    </div>
                ))}
            </div>
            <div className="flex justify-between text-[11px] text-gray-400 mt-1 tabular-nums">
                <span>{series.length > 0 && label(series[0].date)}</span>
                <span>{series.length > 0 && label(series[series.length - 1].date)}</span>
            </div>
        </Panel>
    );
};

/** Barras horizontais (ranking/funil). */
const HBar = ({ label, sub, value, max, display }: { label: string; sub?: string; value: number; max: number; display?: string }) => (
    <div>
        <div className="flex justify-between gap-3 text-sm mb-1">
            <span className="truncate">{label}{sub && <span className="text-gray-400 ml-1.5 text-xs">{sub}</span>}</span>
            <span className="tabular-nums text-gray-600 dark:text-gray-300 shrink-0">{display ?? fmt(value)}</span>
        </div>
        <div className="h-2 rounded-full bg-gray-100 dark:bg-white/10">
            <div className="h-2 rounded-full bg-primary-500 dark:bg-primary-400" style={{ width: `${max === 0 ? 0 : (value / max) * 100}%` }} />
        </div>
    </div>
);

const Ranking = ({ title, items, empty, linkTo }: { title: string; items: RankItem[]; empty: string; linkTo?: (i: RankItem) => string }) => {
    const max = Math.max(1, ...items.map(i => i.value));
    return (
        <Panel className="p-5">
            <h3 className="font-semibold mb-4">{title}</h3>
            <div className="space-y-3">
                {items.length === 0 && <p className="text-sm text-gray-500">{empty}</p>}
                {items.map(i => linkTo
                    ? <Link key={i.id} to={linkTo(i)} className="block hover:opacity-80"><HBar label={i.label} sub={i.sub} value={i.value} max={max} /></Link>
                    : <HBar key={i.id} label={i.label} sub={i.sub} value={i.value} max={max} />)}
            </div>
        </Panel>
    );
};

const Insight = ({ children }: { children: ReactNode }) => (
    <li className="flex gap-2 text-sm"><Info className="h-4 w-4 text-primary-600 shrink-0 mt-0.5" aria-hidden /><span>{children}</span></li>
);

export const AdminDashboard = () => {
    const [days, setDays] = useState(30);
    const [m, setM] = useState<AdminMetrics | null>(null);
    const [stats, setStats] = useState<AdminStats | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => { adminApi.stats().then(setStats).catch(() => setError(true)); }, []);
    useEffect(() => {
        setM(null);
        adminApi.metrics(days).then(setM).catch(() => setError(true));
    }, [days]);

    if (error) return <p className="text-red-600">Não foi possível carregar as métricas.</p>;

    const f = m?.funnel;
    const insights: ReactNode[] = [];
    if (m && f) {
        if (f.signedUp > 0 && pct(f.confirmedEmail, f.signedUp) < 60)
            insights.push(<>Só {pct(f.confirmedEmail, f.signedUp)}% dos cadastros confirmaram o email. Verifique se o email de confirmação está chegando (spam?) ou se há cadastros de robôs.</>);
        if (f.confirmedEmail > 0 && pct(f.createdMusic, f.confirmedEmail) < 30)
            insights.push(<>Poucos novos usuários publicam a primeira cifra ({pct(f.createdMusic, f.confirmedEmail)}%). Um onboarding guiando a primeira cifra pode ajudar.</>);
        if (m.retentionBase > 0 && pct(m.retentionReturned, m.retentionBase) < 20)
            insights.push(<>Retenção semanal baixa ({pct(m.retentionReturned, m.retentionBase)}%). Repertórios/playlists compartilháveis e lembretes por email trazem as pessoas de volta.</>);
        if (stats && stats.totalMusics > 0 && pct(m.musicsInOutros, stats.totalMusics) > 25)
            insights.push(<>{pct(m.musicsInOutros, stats.totalMusics)}% das cifras estão em "Outros". Talvez faltem categorias (ex.: Natal, Louvor, Infantil).</>);
        if (stats && stats.totalMusics > 0 && pct(m.musicsWithoutViews, stats.totalMusics) > 40)
            insights.push(<>{pct(m.musicsWithoutViews, stats.totalMusics)}% das cifras nunca foram vistas por outra pessoa. Melhorar busca e destaque na home pode aumentar a descoberta.</>);
        if (m.openReports > 0)
            insights.push(<>Há <Link to="/admin/reports" className="text-primary-600 underline">{m.openReports} denúncia(s) aberta(s)</Link> aguardando revisão.</>);
    }

    return (
        <>
            <PageHeader
                title="Dashboard"
                subtitle="Crescimento, engajamento e saúde da comunidade"
                actions={
                    <>
                        <div className="inline-flex rounded-lg border border-gray-200 dark:border-dark-border overflow-hidden text-sm" role="group" aria-label="Período">
                            {[7, 30, 90].map(d => (
                                <button key={d} onClick={() => setDays(d)}
                                    className={cn('px-3 h-10', days === d ? 'bg-primary-600 text-white' : 'bg-white dark:bg-dark-surface hover:bg-gray-50 dark:hover:bg-white/5')}>
                                    {d} dias
                                </button>
                            ))}
                        </div>
                        <Link to="/admin/musics/new"><Button leftIcon={<Plus className="h-4 w-4" />}>Nova cifra</Button></Link>
                    </>
                }
            />

            {!m ? <p className="text-gray-500">Carregando métricas...</p> : (
                <div className="space-y-6">
                    {/* KPIs */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <Kpi label="Novos usuários" data={m.newUsers} hint={`${fmt(m.totalUsers)} no total`} />
                        <Kpi label="Novas cifras" data={m.newMusics} hint={stats ? `${fmt(stats.totalMusics)} no total` : undefined} />
                        <Kpi label="Novas playlists" data={m.newPlaylists} hint={stats ? `${fmt(stats.totalPlaylists)} no total` : undefined} />
                        <Kpi label="Visualizações únicas" data={m.views} hint="1 por pessoa a cada 6h, sem contar o autor" />
                    </div>

                    {/* Ativos */}
                    <div className="grid grid-cols-3 gap-4">
                        {[
                            { l: 'Ativos hoje (24h)', v: m.dau },
                            { l: 'Ativos na semana', v: m.wau },
                            { l: 'Ativos no mês', v: m.mau },
                        ].map(x => (
                            <Panel key={x.l} className="p-4">
                                <p className="text-sm text-gray-500 dark:text-gray-400">{x.l}</p>
                                <p className="text-2xl font-bold tabular-nums mt-1">{fmt(x.v)}</p>
                                <p className="text-xs text-gray-400">{pct(x.v, m.totalUsers)}% da base</p>
                            </Panel>
                        ))}
                    </div>

                    {/* Séries */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <DailyBars title="Novos usuários por dia" series={m.series} field="users" />
                        <DailyBars title="Novas cifras por dia" series={m.series} field="musics" />
                        <DailyBars title="Visualizações por dia" series={m.series} field="views" />
                        <DailyBars title="Denúncias por dia" series={m.series} field="reports" />
                    </div>

                    {/* Funil + retenção + saúde */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <Panel className="p-5">
                            <h3 className="font-semibold">Funil de ativação</h3>
                            <p className="text-xs text-gray-500 mb-4">Usuários cadastrados nos últimos {m.days} dias</p>
                            <div className="space-y-3">
                                <HBar label="Cadastraram" value={f!.signedUp} max={f!.signedUp} />
                                <HBar label="Confirmaram email" value={f!.confirmedEmail} max={f!.signedUp} display={`${fmt(f!.confirmedEmail)} · ${pct(f!.confirmedEmail, f!.signedUp)}%`} />
                                <HBar label="Publicaram 1ª cifra" value={f!.createdMusic} max={f!.signedUp} display={`${fmt(f!.createdMusic)} · ${pct(f!.createdMusic, f!.signedUp)}%`} />
                                <HBar label="Criaram playlist" value={f!.createdPlaylist} max={f!.signedUp} display={`${fmt(f!.createdPlaylist)} · ${pct(f!.createdPlaylist, f!.signedUp)}%`} />
                                <HBar label="Voltaram depois do 1º dia" value={f!.returnedAfterFirstDay} max={f!.signedUp} display={`${fmt(f!.returnedAfterFirstDay)} · ${pct(f!.returnedAfterFirstDay, f!.signedUp)}%`} />
                            </div>
                        </Panel>

                        <Panel className="p-5">
                            <h3 className="font-semibold mb-4">Retenção e conteúdo</h3>
                            <dl className="space-y-3 text-sm">
                                <div className="flex justify-between gap-2"><dt className="text-gray-500">Retenção semanal<span className="block text-xs">contas com +7 dias que voltaram na semana</span></dt><dd className="font-semibold tabular-nums">{pct(m.retentionReturned, m.retentionBase)}%</dd></div>
                                <div className="flex justify-between gap-2"><dt className="text-gray-500">Cifras por autor (média)</dt><dd className="font-semibold tabular-nums">{m.avgMusicsPerAuthor.toLocaleString('pt-BR')}</dd></div>
                                <div className="flex justify-between gap-2"><dt className="text-gray-500">Cifras nunca vistas</dt><dd className="font-semibold tabular-nums">{fmt(m.musicsWithoutViews)}</dd></div>
                                <div className="flex justify-between gap-2"><dt className="text-gray-500">Cifras em "Outros"</dt><dd className="font-semibold tabular-nums">{fmt(m.musicsInOutros)}</dd></div>
                                {stats && <div className="flex justify-between gap-2"><dt className="text-gray-500">Cifras privadas</dt><dd className="font-semibold tabular-nums">{fmt(stats.privateMusics)}</dd></div>}
                                {stats && <div className="flex justify-between gap-2"><dt className="text-gray-500">Email não confirmado</dt><dd className="font-semibold tabular-nums"><Link className="hover:underline" to="/admin/users?status=unconfirmed">{fmt(stats.unconfirmedUsers)}</Link></dd></div>}
                            </dl>
                        </Panel>

                        <Panel className="p-5">
                            <h3 className="font-semibold mb-4">Moderação</h3>
                            <div className="space-y-3 text-sm">
                                <Link to="/admin/reports" className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10">
                                    <span className="flex items-center gap-2"><Flag className="h-4 w-4" aria-hidden /> Denúncias abertas</span><b className="tabular-nums">{fmt(m.openReports)}</b>
                                </Link>
                                <Link to="/admin/musics?visibility=hidden" className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10">
                                    <span className="flex items-center gap-2"><EyeOff className="h-4 w-4" aria-hidden /> Conteúdos ocultos</span><b className="tabular-nums">{fmt(m.hiddenContent)}</b>
                                </Link>
                                <Link to="/admin/users?status=blocked" className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10">
                                    <span className="flex items-center gap-2"><Ban className="h-4 w-4" aria-hidden /> Usuários banidos</span><b className="tabular-nums">{fmt(m.bannedUsers)}</b>
                                </Link>
                            </div>
                        </Panel>
                    </div>

                    {insights.length > 0 && (
                        <Panel className="p-5">
                            <h3 className="font-semibold mb-3">O que os números sugerem</h3>
                            <ul className="space-y-2">{insights.map((x, i) => <Insight key={i}>{x}</Insight>)}</ul>
                        </Panel>
                    )}

                    {/* Rankings */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <Ranking title={`Mais vistas (${m.days} dias)`} items={m.topViewed} empty="Sem visualizações no período." linkTo={i => `/admin/musics/${i.id}`} />
                        <Ranking title={`Categorias mais vistas (${m.days} dias)`} items={m.categoryViews} empty="Sem visualizações no período." />
                        <Ranking title="Artistas com mais cifras" items={m.topArtists} empty="Sem cifras." />
                        <Ranking title={`Quem mais publicou (${m.days} dias)`} items={m.topContributors} empty="Ninguém publicou no período." linkTo={i => `/admin/users?open=${i.id}`} />
                    </div>

                    {stats && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <Panel>
                                <h3 className="px-5 py-4 font-semibold border-b border-gray-100 dark:border-dark-border">Cifras recentes</h3>
                                <ul className="divide-y divide-gray-100 dark:divide-dark-border">
                                    {stats.recentMusics.map(i => (
                                        <li key={i.id}><Link to={`/admin/musics/${i.id}`} className="flex justify-between gap-3 px-5 py-3 hover:bg-gray-50 dark:hover:bg-white/5 text-sm">
                                            <span className="truncate">{i.title} <span className="text-gray-500">— {i.subtitle}</span></span>
                                            <span className="text-xs text-gray-400 whitespace-nowrap">{formatDate(i.createdAt)}</span>
                                        </Link></li>
                                    ))}
                                </ul>
                            </Panel>
                            <Panel>
                                <h3 className="px-5 py-4 font-semibold border-b border-gray-100 dark:border-dark-border">Novos usuários</h3>
                                <ul className="divide-y divide-gray-100 dark:divide-dark-border">
                                    {stats.recentUsers.map(i => (
                                        <li key={i.id}><Link to={`/admin/users?open=${i.id}`} className="flex justify-between gap-3 px-5 py-3 hover:bg-gray-50 dark:hover:bg-white/5 text-sm">
                                            <span className="truncate">{i.title} <span className="text-gray-500">— {i.subtitle}</span></span>
                                            <span className="text-xs text-gray-400 whitespace-nowrap">{formatDate(i.createdAt)}</span>
                                        </Link></li>
                                    ))}
                                </ul>
                            </Panel>
                        </div>
                    )}
                </div>
            )}
        </>
    );
};
