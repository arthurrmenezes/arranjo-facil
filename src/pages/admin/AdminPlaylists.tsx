import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Trash2, X, ExternalLink } from 'lucide-react';
import { adminApi, errorMessage, type AdminPlaylist } from '../../services/adminApi';
import { useToast } from '../../components/ui/Toast';
import { Modal, ConfirmModal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { PageHeader, Panel, SearchBox, Select, Pagination, Th, Td, EmptyRow, Pill, Field, inputClass, formatDate, usePagedList } from './adminUi';

export const AdminPlaylists = () => {
    const [params] = useSearchParams();
    const list = usePagedList<AdminPlaylist, { search: string; visibility: string; authorId: string; sort: string }>(
        adminApi.playlists,
        { search: '', visibility: params.get('visibility') ?? '', authorId: params.get('authorId') ?? '', sort: 'recent' },
    );
    const [openId, setOpenId] = useState<string | null>(params.get('open'));

    return (
        <>
            <PageHeader title="Playlists" subtitle={`${list.total} playlist(s)`} />

            <div className="flex flex-wrap gap-2 mb-4">
                <SearchBox value={list.filters.search} onChange={v => list.setFilter('search', v)} placeholder="Título ou autor" />
                <Select value={list.filters.visibility} onChange={v => list.setFilter('visibility', v)} options={[
                    { value: '', label: 'Qualquer visibilidade' }, { value: 'public', label: 'Públicas' }, { value: 'private', label: 'Privadas' }, { value: 'hidden', label: 'Ocultas (moderação)' },
                ]} />
                <Select value={list.filters.sort} onChange={v => list.setFilter('sort', v)} options={[
                    { value: 'recent', label: 'Mais recentes' }, { value: 'oldest', label: 'Mais antigas' },
                    { value: 'size', label: 'Mais músicas' }, { value: 'favorites', label: 'Mais favoritadas' }, { value: 'az', label: 'Título A-Z' },
                ]} />
                {list.filters.authorId && (
                    <button onClick={() => list.setFilter('authorId', '')} className="inline-flex items-center gap-1 h-10 px-3 rounded-lg bg-primary-50 text-primary-700 text-sm dark:bg-primary-900/30 dark:text-primary-300">
                        Filtrado por autor <X className="h-3.5 w-3.5" />
                    </button>
                )}
            </div>

            <Panel>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-white/5">
                            <tr><Th>Playlist</Th><Th>Autor</Th><Th className="text-right">Músicas</Th><Th className="text-right">Favs</Th><Th>Visib.</Th><Th>Criada</Th></tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-dark-border">
                            {list.items.length === 0 && <EmptyRow cols={6} loading={list.loading} />}
                            {list.items.map(p => (
                                <tr key={p.id} onClick={() => setOpenId(p.id)} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5">
                                    <Td>
                                        <p className="font-medium">{p.title}</p>
                                        {p.description && <p className="text-xs text-gray-500 truncate max-w-xs">{p.description}</p>}
                                    </Td>
                                    <Td className="text-gray-600 dark:text-gray-300">{p.authorName}</Td>
                                    <Td className="text-right tabular-nums">{p.musicsCount}</Td>
                                    <Td className="text-right tabular-nums">{p.favorites}</Td>
                                    <Td><div className="flex gap-1">{p.visibility === 'private' ? <Pill tone="yellow">Privada</Pill> : <Pill tone="green">Pública</Pill>}{p.isHidden && <Pill tone="red">Oculta</Pill>}</div></Td>
                                    <Td className="text-gray-500 whitespace-nowrap">{formatDate(p.createdAt)}</Td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <Pagination page={list.page} limit={list.limit} total={list.total} onPage={list.setPage} />
            </Panel>

            {openId && <PlaylistModal id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} />}
        </>
    );
};

const PlaylistModal = ({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) => {
    const { toast } = useToast();
    const [p, setP] = useState<AdminPlaylist | null>(null);
    const [form, setForm] = useState({ title: '', description: '', visibility: 'public' });
    const [saving, setSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);

    const load = () => adminApi.playlist(id).then(x => {
        setP(x);
        setForm({ title: x.title, description: x.description ?? '', visibility: x.visibility });
    }).catch(() => { toast('Playlist não encontrada', 'error'); onClose(); });

    useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

    const save = async () => {
        setSaving(true);
        try {
            await adminApi.updatePlaylist(id, form);
            toast('Playlist salva', 'success');
            onChanged();
            await load();
        } catch (e) { toast(errorMessage(e), 'error'); }
        setSaving(false);
    };

    const removeTrack = async (musicId: string) => {
        try {
            await adminApi.removePlaylistMusic(id, musicId);
            onChanged();
            await load();
        } catch (e) { toast(errorMessage(e), 'error'); }
    };

    return (
        <Modal isOpen onClose={onClose} title={p?.title ?? 'Carregando...'} size="xl">
            {!p ? <p className="text-gray-500">Carregando...</p> : (
                <div className="space-y-5">
                    <p className="text-sm text-gray-500 flex flex-wrap gap-x-3">
                        <span>por {p.authorName}</span>
                        <span>criada {formatDate(p.createdAt)}</span>
                        <Link to={`/playlists/${p.id}`} target="_blank" className="inline-flex items-center gap-1 text-primary-600 hover:underline"><ExternalLink className="h-3.5 w-3.5" />Ver no site</Link>
                    </p>
                    <Field label="Título"><input className={inputClass} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field>
                    <Field label="Descrição"><textarea className={inputClass} rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></Field>
                    <Field label="Visibilidade">
                        <select className={inputClass} value={form.visibility} onChange={e => setForm({ ...form, visibility: e.target.value })}>
                            <option value="public">Pública</option>
                            <option value="private">Privada</option>
                        </select>
                    </Field>

                    <div>
                        <h4 className="font-semibold text-sm mb-2">Músicas ({p.musics?.length ?? 0})</h4>
                        <ul className="border border-gray-100 dark:border-dark-border rounded-lg divide-y divide-gray-100 dark:divide-dark-border max-h-64 overflow-y-auto">
                            {(p.musics ?? []).length === 0 && <li className="px-3 py-4 text-sm text-gray-500">Playlist vazia.</li>}
                            {(p.musics ?? []).map(m => (
                                <li key={m.id} className="flex items-center justify-between px-3 py-2 text-sm">
                                    <Link to={`/admin/musics/${m.id}`} className="hover:text-primary-600 min-w-0 truncate">
                                        {m.title} <span className="text-gray-500">— {m.artist} ({m.originalKey})</span>
                                    </Link>
                                    <button onClick={() => removeTrack(m.id)} className="p-1 text-gray-400 hover:text-red-600" title="Remover da playlist"><X className="h-4 w-4" /></button>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="flex justify-between pt-2">
                        <div className="flex gap-2">
                            <Button variant="danger" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmDelete(true)}>Apagar</Button>
                            <Button variant="outline" onClick={async () => {
                                const hide = !p.isHidden;
                                const reason = hide ? window.prompt('Motivo para ocultar:', 'Violação das diretrizes') : undefined;
                                if (hide && reason === null) return;
                                try {
                                    await adminApi.hidePlaylist(id, hide, reason ?? undefined);
                                    toast(hide ? 'Playlist oculta' : 'Playlist visível novamente', 'success');
                                    onChanged();
                                    await load();
                                } catch (e) { toast(errorMessage(e), 'error'); }
                            }}>{p.isHidden ? 'Reexibir' : 'Ocultar'}</Button>
                        </div>
                        <Button onClick={save} isLoading={saving}>Salvar</Button>
                    </div>
                </div>
            )}
            <ConfirmModal
                isOpen={confirmDelete}
                onClose={() => setConfirmDelete(false)}
                title="Apagar playlist?"
                description="A playlist será apagada. As cifras dentro dela não são afetadas."
                confirmText="Apagar"
                onConfirm={async () => {
                    try {
                        await adminApi.deletePlaylist(id);
                        toast('Playlist apagada', 'success');
                        onChanged();
                        onClose();
                    } catch (e) { toast(errorMessage(e), 'error'); }
                }}
            />
        </Modal>
    );
};
