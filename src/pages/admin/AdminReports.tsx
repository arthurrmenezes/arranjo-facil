import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, EyeOff, Trash2, AlertTriangle, Ban, ExternalLink } from 'lucide-react';
import { adminApi, errorMessage, type AdminReport, type ReportAction } from '../../services/adminApi';
import { REPORT_REASONS } from '../../components/moderation/ReportButton';
import { useToast } from '../../components/ui/Toast';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { PageHeader, Panel, Select, Pagination, Pill, Field, inputClass, formatDate, usePagedList } from './adminUi';

const reasonLabel = (r: string) => REPORT_REASONS.find(x => x.value === r)?.label ?? r;
const typeLabel = { music: 'Cifra', playlist: 'Playlist', user: 'Perfil' } as const;

const publicLink = (r: AdminReport) =>
    r.targetType === 'music' ? `/cifras/${r.targetId}` : r.targetType === 'playlist' ? `/playlists/${r.targetId}` : `/users/${r.targetId}`;
const adminLink = (r: AdminReport) =>
    r.targetType === 'music' ? `/admin/musics/${r.targetId}` : r.targetType === 'playlist' ? `/admin/playlists?open=${r.targetId}` : `/admin/users?open=${r.targetId}`;

const ACTIONS: { action: ReportAction; label: string; icon: typeof Check; variant: 'outline' | 'danger'; for: AdminReport['targetType'][] }[] = [
    { action: 'dismiss', label: 'Improcedente', icon: Check, variant: 'outline', for: ['music', 'playlist', 'user'] },
    { action: 'hide', label: 'Ocultar conteúdo', icon: EyeOff, variant: 'outline', for: ['music', 'playlist'] },
    { action: 'warn', label: 'Advertir autor', icon: AlertTriangle, variant: 'outline', for: ['music', 'playlist', 'user'] },
    { action: 'delete', label: 'Apagar conteúdo', icon: Trash2, variant: 'danger', for: ['music', 'playlist'] },
    { action: 'ban', label: 'Banir autor', icon: Ban, variant: 'danger', for: ['music', 'playlist', 'user'] },
];

export const AdminReports = () => {
    const list = usePagedList<AdminReport, { status: string; targetType: string }>(adminApi.reports, { status: 'open', targetType: '' });
    const [acting, setActing] = useState<{ report: AdminReport; action: ReportAction } | null>(null);

    return (
        <>
            <PageHeader title="Denúncias" subtitle={`${list.total} denúncia(s)`} />

            <div className="flex flex-wrap gap-2 mb-4">
                <Select value={list.filters.status} onChange={v => list.setFilter('status', v)} options={[
                    { value: 'open', label: 'Abertas' }, { value: 'resolved', label: 'Resolvidas' }, { value: 'dismissed', label: 'Improcedentes' }, { value: '', label: 'Todas' },
                ]} />
                <Select value={list.filters.targetType} onChange={v => list.setFilter('targetType', v)} options={[
                    { value: '', label: 'Todos os tipos' }, { value: 'music', label: 'Cifras' }, { value: 'playlist', label: 'Playlists' }, { value: 'user', label: 'Perfis' },
                ]} />
            </div>

            <div className="space-y-3">
                {list.items.length === 0 && (
                    <Panel className="p-10 text-center text-gray-500">{list.loading ? 'Carregando...' : 'Nenhuma denúncia aqui. 🎉'}</Panel>
                )}
                {list.items.map(r => (
                    <Panel key={r.id} className="p-4">
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Pill tone="gray">{typeLabel[r.targetType]}</Pill>
                                    <Pill tone="red">{reasonLabel(r.reason)}</Pill>
                                    {r.openReportsOnTarget > 1 && <Pill tone="yellow">{r.openReportsOnTarget} denúncias abertas neste alvo</Pill>}
                                    {r.targetHidden && <Pill tone="blue">{r.targetType === 'user' ? 'Já banido' : 'Já oculto'}</Pill>}
                                    {r.status !== 'open' && <Pill tone="green">{r.status === 'resolved' ? 'Resolvida' : 'Improcedente'}</Pill>}
                                </div>
                                <p className="font-medium">
                                    {r.targetExists ? (
                                        <Link to={adminLink(r)} className="hover:text-primary-600">{r.targetLabel}</Link>
                                    ) : <span className="text-gray-400">(conteúdo já apagado)</span>}
                                    {r.targetExists && (
                                        <Link to={publicLink(r)} target="_blank" className="inline-flex ml-2 text-gray-400 hover:text-primary-600 align-middle" title="Ver no site"><ExternalLink className="h-4 w-4" /></Link>
                                    )}
                                </p>
                                {r.ownerName && r.targetType !== 'user' && (
                                    <p className="text-sm text-gray-500">Autor: <Link to={`/admin/users?open=${r.ownerId}`} className="hover:underline">{r.ownerName}</Link></p>
                                )}
                                {r.details && <p className="text-sm bg-gray-50 dark:bg-white/5 rounded p-2 mt-1">"{r.details}"</p>}
                                <p className="text-xs text-gray-400">Denunciado por {r.reporterName} em {formatDate(r.createdAt)}</p>
                                {r.resolutionNote && <p className="text-xs text-gray-500">Resolução: {r.resolutionNote}{r.resolvedAt && ` (${formatDate(r.resolvedAt)})`}</p>}
                            </div>
                            {r.status === 'open' && (
                                <div className="flex flex-wrap gap-2 md:justify-end md:max-w-sm shrink-0">
                                    {ACTIONS.filter(a => a.for.includes(r.targetType) && (r.targetExists || a.action === 'dismiss')).map(a => (
                                        <Button key={a.action} size="sm" variant={a.variant} leftIcon={<a.icon className="h-4 w-4" />}
                                            onClick={() => setActing({ report: r, action: a.action })}>
                                            {a.label}
                                        </Button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </Panel>
                ))}
            </div>
            {list.total > list.limit && (
                <Panel className="mt-3"><Pagination page={list.page} limit={list.limit} total={list.total} onPage={list.setPage} /></Panel>
            )}

            {acting && <ResolveModal {...acting} onClose={() => setActing(null)} onDone={() => { setActing(null); list.reload(); }} />}
        </>
    );
};

const ResolveModal = ({ report, action, onClose, onDone }: { report: AdminReport; action: ReportAction; onClose: () => void; onDone: () => void }) => {
    const { toast } = useToast();
    const [note, setNote] = useState('');
    const [banDays, setBanDays] = useState('7');
    const [notify, setNotify] = useState(true);
    const [hideAll, setHideAll] = useState(false);
    const [busy, setBusy] = useState(false);
    const label = ACTIONS.find(a => a.action === action)!.label;

    const submit = async () => {
        setBusy(true);
        try {
            await adminApi.resolveReport(report.id, {
                action,
                note: note.trim() || undefined,
                banDays: action === 'ban' ? Number(banDays) || undefined : undefined,
                notifyByEmail: notify,
                hideAllContent: hideAll,
            });
            toast('Denúncia resolvida', 'success');
            onDone();
        } catch (e) {
            toast(errorMessage(e), 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal isOpen onClose={onClose} title={`${label}: ${report.targetLabel ?? ''}`}
            footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button variant={action === 'ban' || action === 'delete' ? 'danger' : 'primary'} isLoading={busy} onClick={submit}>Confirmar</Button></>}>
            <div className="space-y-4">
                <p className="text-sm text-gray-500">
                    {action === 'dismiss' && 'Fecha a denúncia sem punição. Se o conteúdo foi ocultado automaticamente por denúncias, ele volta a aparecer.'}
                    {action === 'hide' && 'O conteúdo some para o público, mas o autor ainda vê, com o motivo.'}
                    {action === 'delete' && 'Apaga o conteúdo permanentemente.'}
                    {action === 'warn' && 'Oculta o conteúdo denunciado e registra uma advertência no autor.'}
                    {action === 'ban' && 'Oculta o conteúdo denunciado e suspende a conta do autor.'}
                    {' '}Todas as denúncias abertas sobre este alvo serão fechadas.
                </p>
                <Field label={action === 'dismiss' ? 'Observação (interna)' : 'Motivo (o usuário verá)'}>
                    <input className={inputClass} value={note} onChange={e => setNote(e.target.value)} placeholder={`Ex.: ${reasonLabel(report.reason)}`} />
                </Field>
                {action === 'ban' && (
                    <>
                        <Field label="Duração">
                            <Select value={banDays} onChange={setBanDays} className="w-full" options={[
                                { value: '1', label: '1 dia' }, { value: '7', label: '7 dias' }, { value: '30', label: '30 dias' }, { value: '0', label: 'Permanente' },
                            ]} />
                        </Field>
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hideAll} onChange={e => setHideAll(e.target.checked)} /> Ocultar todo o conteúdo do autor</label>
                    </>
                )}
                {(action === 'warn' || action === 'ban') && (
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} /> Avisar o autor por email</label>
                )}
            </div>
        </Modal>
    );
};
