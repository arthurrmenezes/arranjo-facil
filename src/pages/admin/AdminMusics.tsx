import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Eye, EyeOff, Tag, X } from 'lucide-react';
import { adminApi, errorMessage, type AdminMusic } from '../../services/adminApi';
import { CATEGORIES } from '../../lib/constants';
import { useToast } from '../../components/ui/Toast';
import { ConfirmModal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { PageHeader, Panel, SearchBox, Select, Pagination, Th, Td, EmptyRow, Pill, formatDate, usePagedList } from './adminUi';

export const AdminMusics = () => {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const { toast } = useToast();
    const list = usePagedList<AdminMusic, { search: string; category: string; visibility: string; authorId: string; sort: string }>(
        adminApi.musics,
        { search: '', category: params.get('category') ?? '', visibility: params.get('visibility') ?? '', authorId: params.get('authorId') ?? '', sort: 'recent' },
        25,
    );
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [bulkCategory, setBulkCategory] = useState('');
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

    const allChecked = list.items.length > 0 && list.items.every(m => selected.has(m.id));
    const toggle = (id: string) => setSelected(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const toggleAll = () => setSelected(allChecked ? new Set() : new Set(list.items.map(m => m.id)));

    const bulk = async (action: 'delete' | 'public' | 'private' | 'category', value?: string) => {
        try {
            const r = await adminApi.bulkMusics([...selected], action, value);
            toast(`${r.affected} cifra(s) atualizada(s)`, 'success');
            setSelected(new Set());
            list.reload();
        } catch (e) { toast(errorMessage(e), 'error'); }
    };

    return (
        <>
            <PageHeader
                title="Cifras"
                subtitle={`${list.total} cifra(s)`}
                actions={<Link to="/admin/musics/new"><Button leftIcon={<Plus className="h-4 w-4" />}>Nova cifra</Button></Link>}
            />

            <div className="flex flex-wrap gap-2 mb-4">
                <SearchBox value={list.filters.search} onChange={v => list.setFilter('search', v)} placeholder="Título, artista ou autor" />
                <Select value={list.filters.category} onChange={v => list.setFilter('category', v)}
                    options={[{ value: '', label: 'Todas categorias' }, ...CATEGORIES.map(c => ({ value: c, label: c }))]} />
                <Select value={list.filters.visibility} onChange={v => list.setFilter('visibility', v)} options={[
                    { value: '', label: 'Qualquer visibilidade' }, { value: 'public', label: 'Públicas' }, { value: 'private', label: 'Privadas' }, { value: 'hidden', label: 'Ocultas (moderação)' },
                ]} />
                <Select value={list.filters.sort} onChange={v => list.setFilter('sort', v)} options={[
                    { value: 'recent', label: 'Mais recentes' }, { value: 'updated', label: 'Editadas recentemente' },
                    { value: 'oldest', label: 'Mais antigas' }, { value: 'views', label: 'Mais vistas' },
                    { value: 'favorites', label: 'Mais favoritadas' }, { value: 'az', label: 'Título A-Z' },
                ]} />
                {list.filters.authorId && (
                    <button onClick={() => list.setFilter('authorId', '')} className="inline-flex items-center gap-1 h-10 px-3 rounded-lg bg-primary-50 text-primary-700 text-sm dark:bg-primary-900/30 dark:text-primary-300">
                        Filtrado por autor <X className="h-3.5 w-3.5" />
                    </button>
                )}
            </div>

            {selected.size > 0 && (
                <div className="flex flex-wrap items-center gap-2 mb-3 p-3 rounded-lg bg-primary-50 dark:bg-primary-900/20 text-sm">
                    <span className="font-medium mr-2">{selected.size} selecionada(s)</span>
                    <Button size="sm" variant="outline" leftIcon={<Eye className="h-4 w-4" />} onClick={() => bulk('public')}>Tornar públicas</Button>
                    <Button size="sm" variant="outline" leftIcon={<EyeOff className="h-4 w-4" />} onClick={() => bulk('private')}>Tornar privadas</Button>
                    <Select value={bulkCategory} onChange={setBulkCategory} className="h-8"
                        options={[{ value: '', label: 'Mudar categoria...' }, ...CATEGORIES.map(c => ({ value: c, label: c }))]} />
                    <Button size="sm" variant="outline" leftIcon={<Tag className="h-4 w-4" />} disabled={!bulkCategory} onClick={() => bulk('category', bulkCategory)}>Aplicar</Button>
                    <Button size="sm" variant="danger" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmBulkDelete(true)}>Apagar</Button>
                </div>
            )}

            <Panel>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-white/5">
                            <tr>
                                <Th className="w-10"><input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Selecionar todas" /></Th>
                                <Th>Música</Th><Th>Autor</Th><Th>Tom</Th><Th>Categoria</Th><Th>Visib.</Th>
                                <Th className="text-right">Views</Th><Th className="text-right">Favs</Th><Th>Atualizada</Th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-dark-border">
                            {list.items.length === 0 && <EmptyRow cols={9} loading={list.loading} />}
                            {list.items.map(m => (
                                <tr key={m.id} className="hover:bg-gray-50 dark:hover:bg-white/5 cursor-pointer" onClick={() => navigate(`/admin/musics/${m.id}`)}>
                                    <Td><input type="checkbox" checked={selected.has(m.id)} onClick={e => e.stopPropagation()} onChange={() => toggle(m.id)} /></Td>
                                    <Td>
                                        <p className="font-medium">{m.title}</p>
                                        <p className="text-xs text-gray-500">{m.artist}</p>
                                    </Td>
                                    <Td className="text-gray-600 dark:text-gray-300">{m.authorName}</Td>
                                    <Td className="font-mono">{m.originalKey}</Td>
                                    <Td>{m.category}</Td>
                                    <Td><div className="flex gap-1">{m.visibility === 'private' ? <Pill tone="yellow">Privada</Pill> : <Pill tone="green">Pública</Pill>}{m.isHidden && <Pill tone="red">Oculta</Pill>}</div></Td>
                                    <Td className="text-right tabular-nums">{m.views}</Td>
                                    <Td className="text-right tabular-nums">{m.favorites}</Td>
                                    <Td className="text-gray-500 whitespace-nowrap">{formatDate(m.updatedAt)}</Td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <Pagination page={list.page} limit={list.limit} total={list.total} onPage={p => { list.setPage(p); setSelected(new Set()); }} />
            </Panel>

            <ConfirmModal
                isOpen={confirmBulkDelete}
                onClose={() => setConfirmBulkDelete(false)}
                title="Apagar cifras?"
                description={`Apagar ${selected.size} cifra(s) permanentemente? Elas também saem de todas as playlists.`}
                confirmText="Apagar"
                onConfirm={() => bulk('delete')}
            />
        </>
    );
};
