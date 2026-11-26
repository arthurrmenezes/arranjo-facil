import { Link, useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { adminApi, type ModerationLog } from '../../services/adminApi';
import { PageHeader, Panel, Pagination, Th, Td, EmptyRow, Pill, usePagedList } from './adminUi';

const ACTION_LABELS: Record<string, { label: string; tone: 'gray' | 'green' | 'red' | 'yellow' | 'blue' }> = {
    ban: { label: 'Banimento', tone: 'red' },
    unban: { label: 'Desbanimento', tone: 'green' },
    warn: { label: 'Advertência', tone: 'yellow' },
    hide: { label: 'Ocultou', tone: 'yellow' },
    unhide: { label: 'Reexibiu', tone: 'green' },
    delete: { label: 'Apagou', tone: 'red' },
    role: { label: 'Papel', tone: 'blue' },
    password: { label: 'Senha', tone: 'blue' },
    report_dismiss: { label: 'Denúncia improcedente', tone: 'gray' },
    report_hide: { label: 'Denúncia → ocultou', tone: 'yellow' },
    report_delete: { label: 'Denúncia → apagou', tone: 'red' },
};

const TYPE: Record<string, string> = { user: 'Usuário', music: 'Cifra', playlist: 'Playlist' };

const targetLink = (l: ModerationLog) =>
    l.targetType === 'music' ? `/admin/musics/${l.targetId}` : l.targetType === 'user' ? `/admin/users?open=${l.targetId}` : null;

export const AdminLogs = () => {
    const [params, setParams] = useSearchParams();
    const targetId = params.get('targetId') ?? '';
    const list = usePagedList<ModerationLog, { targetId: string }>(adminApi.logs, { targetId }, 30);

    return (
        <>
            <PageHeader title="Histórico de moderação" subtitle="Tudo que os administradores fizeram, com data e motivo" />
            {targetId && (
                <button onClick={() => { setParams({}); list.setFilter('targetId', ''); }}
                    className="mb-4 inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-primary-50 text-primary-700 text-sm dark:bg-primary-900/30 dark:text-primary-300">
                    Filtrado por um alvo <X className="h-3.5 w-3.5" />
                </button>
            )}
            <Panel>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-white/5">
                            <tr><Th>Quando</Th><Th>Admin</Th><Th>Ação</Th><Th>Alvo</Th><Th>Motivo</Th></tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-dark-border">
                            {list.items.length === 0 && <EmptyRow cols={5} loading={list.loading} />}
                            {list.items.map(l => {
                                const a = ACTION_LABELS[l.action] ?? { label: l.action, tone: 'gray' as const };
                                const link = targetLink(l);
                                return (
                                    <tr key={l.id}>
                                        <Td className="whitespace-nowrap text-gray-500">{new Date(l.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</Td>
                                        <Td>{l.adminName}</Td>
                                        <Td><Pill tone={a.tone}>{a.label}</Pill></Td>
                                        <Td>
                                            <span className="text-gray-500 text-xs mr-1">{TYPE[l.targetType] ?? l.targetType}</span>
                                            {link ? <Link to={link} className="hover:text-primary-600">{l.targetLabel ?? l.targetId}</Link> : (l.targetLabel ?? l.targetId)}
                                        </Td>
                                        <Td className="text-gray-600 dark:text-gray-300">{l.reason}</Td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <Pagination page={list.page} limit={list.limit} total={list.total} onPage={list.setPage} />
            </Panel>
        </>
    );
};
