import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShieldCheck, Ban, KeyRound, Trash2, ExternalLink, FileText, ListMusic, AlertTriangle } from 'lucide-react';
import { adminApi, errorMessage, type AdminUser } from '../../services/adminApi';
import { useStore } from '../../store/useStore';
import { useToast } from '../../components/ui/Toast';
import { Modal, ConfirmModal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Avatar } from '../../components/ui/Avatar';
import { PageHeader, Panel, SearchBox, Select, Pagination, Th, Td, EmptyRow, Pill, Field, inputClass, formatDate, usePagedList } from './adminUi';

export const AdminUsers = () => {
    const [params, setParams] = useSearchParams();
    const list = usePagedList<AdminUser, { search: string; status: string; sort: string }>(
        adminApi.users,
        { search: '', status: params.get('status') ?? '', sort: 'recent' },
    );
    const [openId, setOpenId] = useState<string | null>(params.get('open'));

    const close = () => {
        setOpenId(null);
        if (params.has('open')) { params.delete('open'); setParams(params, { replace: true }); }
    };

    return (
        <>
            <PageHeader title="Usuários" subtitle={`${list.total} usuário(s)`} />

            <div className="flex flex-wrap gap-2 mb-4">
                <SearchBox value={list.filters.search} onChange={v => list.setFilter('search', v)} placeholder="Nome, username ou email" />
                <Select value={list.filters.status} onChange={v => list.setFilter('status', v)} options={[
                    { value: '', label: 'Todos' },
                    { value: 'admin', label: 'Admins' },
                    { value: 'blocked', label: 'Banidos' },
                    { value: 'unconfirmed', label: 'Email não confirmado' },
                ]} />
                <Select value={list.filters.sort} onChange={v => list.setFilter('sort', v)} options={[
                    { value: 'recent', label: 'Mais recentes' },
                    { value: 'oldest', label: 'Mais antigos' },
                    { value: 'az', label: 'Nome A-Z' },
                    { value: 'musics', label: 'Mais cifras' },
                ]} />
            </div>

            <Panel>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-white/5">
                            <tr><Th>Usuário</Th><Th>Status</Th><Th className="text-right">Cifras</Th><Th className="text-right">Playlists</Th><Th>Criado em</Th></tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-dark-border">
                            {list.items.length === 0 && <EmptyRow cols={5} loading={list.loading} />}
                            {list.items.map(u => (
                                <tr key={u.id} onClick={() => setOpenId(u.id)} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5">
                                    <Td>
                                        <div className="flex items-center gap-3">
                                            <Avatar src={u.avatar} alt={u.name} size="sm" />
                                            <div className="min-w-0">
                                                <p className="font-medium truncate">{u.name}</p>
                                                <p className="text-xs text-gray-500 truncate">@{u.username} · {u.email}</p>
                                            </div>
                                        </div>
                                    </Td>
                                    <Td>
                                        <div className="flex gap-1 flex-wrap">
                                            {u.isAdmin && <Pill tone="blue">Admin</Pill>}
                                            {u.isBlocked && <Pill tone="red">Banido</Pill>}
                                            {u.warnings > 0 && <Pill tone="yellow">{u.warnings} adv.</Pill>}
                                            {!u.emailConfirmed && <Pill tone="yellow">Não confirmado</Pill>}
                                            {!u.isAdmin && !u.isBlocked && u.emailConfirmed && <Pill tone="green">Ativo</Pill>}
                                        </div>
                                    </Td>
                                    <Td className="text-right tabular-nums">{u.musicsCount}</Td>
                                    <Td className="text-right tabular-nums">{u.playlistsCount}</Td>
                                    <Td className="text-gray-500 whitespace-nowrap">{formatDate(u.createdAt)}</Td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <Pagination page={list.page} limit={list.limit} total={list.total} onPage={list.setPage} />
            </Panel>

            {openId && <UserModal id={openId} onClose={close} onChanged={list.reload} />}
        </>
    );
};

const UserModal = ({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) => {
    const { toast } = useToast();
    const { currentUser } = useStore();
    const [user, setUser] = useState<AdminUser | null>(null);
    const [form, setForm] = useState({ name: '', username: '', email: '', bio: '', avatar: '', emailConfirmed: false });
    const [saving, setSaving] = useState(false);
    const [password, setPassword] = useState('');
    const [blockDays, setBlockDays] = useState('7');
    const [banReason, setBanReason] = useState('');
    const [hideContent, setHideContent] = useState(false);
    const [warnReason, setWarnReason] = useState('');
    const [notify, setNotify] = useState(true);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const isSelf = currentUser?.id === id;

    const load = () => adminApi.user(id).then(u => {
        setUser(u);
        setForm({ name: u.name, username: u.username, email: u.email, bio: u.bio ?? '', avatar: u.avatar ?? '', emailConfirmed: u.emailConfirmed });
    }).catch(() => { toast('Usuário não encontrado', 'error'); onClose(); });

    useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

    const run = async (fn: () => Promise<unknown>, ok: string) => {
        try {
            await fn();
            toast(ok, 'success');
            await load();
            onChanged();
        } catch (e) {
            toast(errorMessage(e), 'error');
        }
    };

    const save = async () => {
        setSaving(true);
        await run(() => adminApi.updateUser(id, form), 'Usuário atualizado');
        setSaving(false);
    };

    return (
        <Modal isOpen onClose={onClose} title={user ? user.name : 'Carregando...'} size="xl">
            {!user ? <p className="text-gray-500">Carregando...</p> : (
                <div className="space-y-6">
                    <div className="flex items-center gap-4">
                        <Avatar src={user.avatar} alt={user.name} size="lg" />
                        <div className="text-sm text-gray-500 space-y-1">
                            <p>Criado em {formatDate(user.createdAt)} · {user.hasPassword ? 'login com senha' : 'login só com Google'}</p>
                            <p>{user.followersCount} seguidores · {user.followingCount} seguindo</p>
                            <p>Último acesso: {user.lastSeenAt ? formatDate(user.lastSeenAt) : 'nunca registrado'}{user.lastLoginAt && <> · último login {formatDate(user.lastLoginAt)}</>}</p>
                            <Link to={`/admin/logs?targetId=${user.id}`} className="text-primary-600 hover:underline">Histórico de moderação</Link>
                            <div className="flex gap-3 flex-wrap">
                                <Link to={`/admin/musics?authorId=${user.id}`} className="inline-flex items-center gap-1 text-primary-600 hover:underline"><FileText className="h-3.5 w-3.5" />{user.musicsCount} cifras</Link>
                                <Link to={`/admin/playlists?authorId=${user.id}`} className="inline-flex items-center gap-1 text-primary-600 hover:underline"><ListMusic className="h-3.5 w-3.5" />{user.playlistsCount} playlists</Link>
                                <Link to={`/users/${user.id}`} target="_blank" className="inline-flex items-center gap-1 text-primary-600 hover:underline"><ExternalLink className="h-3.5 w-3.5" />Perfil público</Link>
                            </div>
                        </div>
                    </div>

                    <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label="Nome"><input className={inputClass} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
                        <Field label="Username"><input className={inputClass} value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} /></Field>
                        <Field label="Email"><input className={inputClass} type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
                        <Field label="URL do avatar"><input className={inputClass} value={form.avatar} onChange={e => setForm({ ...form, avatar: e.target.value })} /></Field>
                        <div className="sm:col-span-2">
                            <Field label="Bio"><textarea className={inputClass} rows={2} value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} /></Field>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={form.emailConfirmed} onChange={e => setForm({ ...form, emailConfirmed: e.target.checked })} />
                            Email confirmado
                        </label>
                        <div className="flex justify-end"><Button onClick={save} isLoading={saving}>Salvar alterações</Button></div>
                    </section>

                    <section className="border-t border-gray-100 dark:border-dark-border pt-5 space-y-4">
                        <h4 className="font-semibold">Ações</h4>

                        <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4" /> Administrador: <b>{user.isAdmin ? 'sim' : 'não'}</b></div>
                            <Button size="sm" variant="outline" disabled={isSelf}
                                onClick={() => run(() => adminApi.setAdmin(id, !user.isAdmin), user.isAdmin ? 'Admin removido' : 'Promovido a admin')}>
                                {user.isAdmin ? 'Remover admin' : 'Tornar admin'}
                            </Button>
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                                <div className="flex items-center gap-2 text-sm"><AlertTriangle className="h-4 w-4" /> Advertências: <b>{user.warnings}</b></div>
                                <div className="flex gap-2 flex-1 min-w-[260px] justify-end">
                                    <input className={inputClass + ' flex-1'} placeholder="Motivo da advertência" value={warnReason} onChange={e => setWarnReason(e.target.value)} />
                                    <Button size="sm" variant="outline" disabled={!warnReason.trim() || isSelf}
                                        onClick={() => run(() => adminApi.warn(id, warnReason.trim(), notify).then(() => setWarnReason('')), 'Advertência enviada')}>Advertir</Button>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-lg border border-gray-200 dark:border-dark-border p-3 space-y-3">
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                                <div className="flex items-center gap-2 text-sm">
                                    <Ban className="h-4 w-4" />
                                    {user.isBlocked
                                        ? <>Banido {user.lockoutEnd && new Date(user.lockoutEnd).getFullYear() > 2100 ? <b>permanentemente</b> : <>até <b>{formatDate(user.lockoutEnd!)}</b></>}{user.banReason && <> — {user.banReason}</>}</>
                                        : 'Conta ativa'}
                                </div>
                                {user.isBlocked && (
                                    <Button size="sm" variant="outline" onClick={() => run(() => adminApi.block(id, { blocked: false }), 'Banimento removido')}>Remover banimento</Button>
                                )}
                            </div>
                            {!user.isBlocked && (
                                <>
                                    <div className="flex gap-2 flex-wrap">
                                        <input className={inputClass + ' flex-1 min-w-[200px]'} placeholder="Motivo (aparece para o usuário)" value={banReason} onChange={e => setBanReason(e.target.value)} />
                                        <Select value={blockDays} onChange={setBlockDays} options={[
                                            { value: '1', label: '1 dia' }, { value: '7', label: '7 dias' }, { value: '30', label: '30 dias' }, { value: '0', label: 'Permanente' },
                                        ]} />
                                    </div>
                                    <div className="flex items-center justify-between gap-3 flex-wrap">
                                        <label className="flex items-center gap-2 text-sm">
                                            <input type="checkbox" checked={hideContent} onChange={e => setHideContent(e.target.checked)} />
                                            Ocultar todas as cifras e playlists dele (spam/bot)
                                        </label>
                                        <Button size="sm" variant="danger" disabled={isSelf}
                                            onClick={() => run(() => adminApi.block(id, { blocked: true, days: Number(blockDays) || undefined, reason: banReason.trim() || undefined, notifyByEmail: notify, hideContent }), 'Usuário banido')}>Banir</Button>
                                    </div>
                                </>
                            )}
                        </div>

                        <label className="flex items-center gap-2 text-sm text-gray-500">
                            <input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} />
                            Avisar o usuário por email em advertências e banimentos
                        </label>

                        <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-2 text-sm"><KeyRound className="h-4 w-4" /> Definir nova senha</div>
                            <div className="flex gap-2">
                                <input className={inputClass + ' w-48'} type="text" placeholder="mín. 6 caracteres" value={password} onChange={e => setPassword(e.target.value)} />
                                <Button size="sm" variant="outline" disabled={password.length < 6}
                                    onClick={() => run(() => adminApi.setPassword(id, password).then(() => setPassword('')), 'Senha alterada')}>Aplicar</Button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 flex-wrap pt-2">
                            <p className="text-sm text-red-600">Apagar o usuário remove também todas as cifras e playlists dele.</p>
                            <Button size="sm" variant="danger" disabled={isSelf} leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmDelete(true)}>Apagar usuário</Button>
                        </div>
                    </section>
                </div>
            )}

            <ConfirmModal
                isOpen={confirmDelete}
                onClose={() => setConfirmDelete(false)}
                title="Apagar usuário?"
                description={`Isso apaga ${user?.name} e ${user?.musicsCount ?? 0} cifra(s) / ${user?.playlistsCount ?? 0} playlist(s). Não dá para desfazer.`}
                confirmText="Apagar"
                onConfirm={async () => {
                    try {
                        await adminApi.deleteUser(id);
                        toast('Usuário apagado', 'success');
                        onChanged();
                        onClose();
                    } catch (e) { toast(errorMessage(e), 'error'); }
                }}
            />
        </Modal>
    );
};
