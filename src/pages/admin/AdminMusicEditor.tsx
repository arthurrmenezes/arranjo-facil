import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save, Trash2, ExternalLink, Eye, EyeOff } from 'lucide-react';
import { adminApi, errorMessage, type AdminMusic, type AdminUser, type SaveMusic } from '../../services/adminApi';
import { CATEGORIES, KEYS, TUNINGS } from '../../lib/constants';
import { useToast } from '../../components/ui/Toast';
import { ConfirmModal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { CifraRenderer } from '../../components/cifra/CifraRenderer';
import { Field, Panel, inputClass, formatDate } from './adminUi';

const EMPTY: SaveMusic = { title: '', artist: '', content: '', originalKey: 'C', tuning: TUNINGS[0], category: 'Outros', visibility: 'public', tags: [], capo: 0, bpm: null, referenceUrl: null };

export const AdminMusicEditor = () => {
    const { id } = useParams<{ id: string }>();
    const isNew = !id;
    const navigate = useNavigate();
    const { toast } = useToast();

    const [music, setMusic] = useState<AdminMusic | null>(null);
    const [form, setForm] = useState<SaveMusic>(EMPTY);
    const [tagsText, setTagsText] = useState('');
    const [loading, setLoading] = useState(!isNew);
    const [saving, setSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [preview, setPreview] = useState(false);

    // Troca de autor
    const [authorQuery, setAuthorQuery] = useState('');
    const [authorResults, setAuthorResults] = useState<AdminUser[]>([]);
    const [newAuthor, setNewAuthor] = useState<AdminUser | null>(null);

    useEffect(() => {
        if (isNew) return;
        adminApi.music(id!).then(m => {
            setMusic(m);
            setForm({ title: m.title, artist: m.artist, content: m.content ?? '', originalKey: m.originalKey, tuning: m.tuning, category: m.category, visibility: m.visibility, tags: m.tags, capo: m.capo ?? 0, bpm: m.bpm ?? null, referenceUrl: m.referenceUrl ?? null });
            setTagsText(m.tags.join(', '));
        }).catch(() => { toast('Cifra não encontrada', 'error'); navigate('/admin/musics'); })
            .finally(() => setLoading(false));
    }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (authorQuery.trim().length < 2) { setAuthorResults([]); return; }
        const t = setTimeout(() => adminApi.users({ search: authorQuery, limit: 6 }).then(r => setAuthorResults(r.items)).catch(() => {}), 300);
        return () => clearTimeout(t);
    }, [authorQuery]);

    const set = <K extends keyof SaveMusic>(k: K, v: SaveMusic[K]) => setForm(f => ({ ...f, [k]: v }));

    const save = async () => {
        if (!form.title.trim() || !form.artist.trim() || !form.content.trim()) {
            toast('Título, artista e conteúdo são obrigatórios', 'error');
            return;
        }
        setSaving(true);
        const payload: SaveMusic = {
            ...form,
            tags: tagsText.split(',').map(t => t.trim()).filter(Boolean),
            authorId: newAuthor?.id,
        };
        try {
            const saved = isNew ? await adminApi.createMusic(payload) : await adminApi.updateMusic(id!, payload);
            toast(isNew ? 'Cifra criada' : 'Cifra salva', 'success');
            setNewAuthor(null);
            if (isNew) navigate(`/admin/musics/${saved.id}`, { replace: true });
            else setMusic(saved);
        } catch (e) {
            toast(errorMessage(e), 'error');
        } finally {
            setSaving(false);
        }
    };

    const toggleHidden = async () => {
        if (!music) return;
        const hide = !music.isHidden;
        const reason = hide ? window.prompt('Motivo para ocultar (o autor verá esta mensagem):', 'Violação das diretrizes') : undefined;
        if (hide && reason === null) return;
        try {
            await adminApi.hideMusic(music.id, hide, reason ?? undefined);
            setMusic({ ...music, isHidden: hide, hiddenReason: reason ?? undefined });
            toast(hide ? 'Cifra oculta do público' : 'Cifra visível novamente', 'success');
        } catch (e) { toast(errorMessage(e), 'error'); }
    };

    if (loading) return <p className="text-gray-500">Carregando...</p>;

    return (
        <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-3">
                    <Link to="/admin/musics" className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/5"><ArrowLeft className="h-5 w-5" /></Link>
                    <div>
                        <h1 className="text-2xl font-bold">{isNew ? 'Nova cifra' : form.title || 'Sem título'}</h1>
                        {music && (
                            <p className="text-xs text-gray-500">
                                {music.isHidden && <span className="text-red-600 font-medium">OCULTA{music.hiddenReason ? ` (${music.hiddenReason})` : ''} · </span>}
                                por {music.authorName} · criada {formatDate(music.createdAt)} · editada {formatDate(music.updatedAt)} · {music.views} views · {music.favorites} favs
                            </p>
                        )}
                    </div>
                </div>
                <div className="flex gap-2">
                    {music && (
                        <Link to={`/cifras/${music.id}`} target="_blank"><Button variant="ghost" leftIcon={<ExternalLink className="h-4 w-4" />}>Ver no site</Button></Link>
                    )}
                    {music && (
                        <Button variant="outline" leftIcon={music.isHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />} onClick={toggleHidden}>
                            {music.isHidden ? 'Reexibir' : 'Ocultar'}
                        </Button>
                    )}
                    {!isNew && <Button variant="danger" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmDelete(true)}>Apagar</Button>}
                    <Button leftIcon={<Save className="h-4 w-4" />} isLoading={saving} onClick={save}>Salvar</Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Panel className="p-5 space-y-4 lg:col-span-1 h-fit">
                    <Field label="Título"><input className={inputClass} value={form.title} onChange={e => set('title', e.target.value)} /></Field>
                    <Field label="Artista"><input className={inputClass} value={form.artist} onChange={e => set('artist', e.target.value)} /></Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Tom original">
                            <select className={inputClass} value={form.originalKey} onChange={e => set('originalKey', e.target.value)}>
                                {[...new Set([form.originalKey, ...KEYS])].map(k => <option key={k}>{k}</option>)}
                            </select>
                        </Field>
                        <Field label="Visibilidade">
                            <select className={inputClass} value={form.visibility} onChange={e => set('visibility', e.target.value as 'public' | 'private')}>
                                <option value="public">Pública</option>
                                <option value="private">Privada</option>
                            </select>
                        </Field>
                    </div>
                    <Field label="Afinação">
                        <select className={inputClass} value={form.tuning} onChange={e => set('tuning', e.target.value)}>
                            {[...new Set([form.tuning, ...TUNINGS])].map(t => <option key={t}>{t}</option>)}
                        </select>
                    </Field>
                    <Field label="Categoria">
                        <select className={inputClass} value={form.category} onChange={e => set('category', e.target.value)}>
                            {[...new Set([form.category, ...CATEGORIES])].map(c => <option key={c}>{c}</option>)}
                        </select>
                    </Field>
                    <Field label="Tags (separadas por vírgula)"><input className={inputClass} value={tagsText} onChange={e => setTagsText(e.target.value)} placeholder="natal, missa, entrada" /></Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Capotraste">
                            <select className={inputClass} value={form.capo} onChange={e => set('capo', Number(e.target.value))}>
                                <option value={0}>Sem capo</option>
                                {Array.from({ length: 11 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}ª casa</option>)}
                            </select>
                        </Field>
                        <Field label="BPM">
                            <input
                                className={inputClass}
                                type="number"
                                min={30}
                                max={300}
                                value={form.bpm ?? ''}
                                onChange={e => set('bpm', e.target.value ? Number(e.target.value) : null)}
                            />
                        </Field>
                    </div>
                    <Field label="Link de referência">
                        <input className={inputClass} value={form.referenceUrl ?? ''} onChange={e => set('referenceUrl', e.target.value || null)} placeholder="https://www.youtube.com/watch?v=..." />
                    </Field>

                    <div className="pt-2 border-t border-gray-100 dark:border-dark-border space-y-2">
                        <Field label={isNew ? 'Autor (vazio = você)' : 'Transferir autoria'}>
                            <input className={inputClass} value={authorQuery} onChange={e => setAuthorQuery(e.target.value)} placeholder="Buscar usuário..." />
                        </Field>
                        {authorResults.length > 0 && (
                            <ul className="border border-gray-200 dark:border-dark-border rounded-lg divide-y divide-gray-100 dark:divide-dark-border text-sm">
                                {authorResults.map(u => (
                                    <li key={u.id}>
                                        <button type="button" className="w-full text-left px-3 py-2 hover:bg-gray-50 dark:hover:bg-white/5"
                                            onClick={() => { setNewAuthor(u); setAuthorQuery(''); setAuthorResults([]); }}>
                                            {u.name} <span className="text-gray-500">@{u.username}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {newAuthor && (
                            <p className="text-sm">Novo autor: <b>{newAuthor.name}</b> <button className="text-primary-600 ml-1" onClick={() => setNewAuthor(null)}>desfazer</button> <span className="text-gray-500">(aplica ao salvar)</span></p>
                        )}
                    </div>
                </Panel>

                <Panel className="lg:col-span-2 flex flex-col">
                    <div className="flex border-b border-gray-100 dark:border-dark-border text-sm">
                        <button className={`px-4 py-3 ${!preview ? 'border-b-2 border-primary-600 font-medium' : 'text-gray-500'}`} onClick={() => setPreview(false)}>Editar</button>
                        <button className={`px-4 py-3 ${preview ? 'border-b-2 border-primary-600 font-medium' : 'text-gray-500'}`} onClick={() => setPreview(true)}>Pré-visualizar</button>
                    </div>
                    {preview ? (
                        <div className="p-5 overflow-auto"><CifraRenderer content={form.content} /></div>
                    ) : (
                        <textarea
                            className="flex-1 min-h-[60vh] p-5 font-mono text-sm bg-transparent focus:outline-none resize-y"
                            value={form.content}
                            onChange={e => set('content', e.target.value)}
                            placeholder={'[Intro] C G Am F\n\nC          G\nLetra da música...'}
                            spellCheck={false}
                        />
                    )}
                </Panel>
            </div>

            <ConfirmModal
                isOpen={confirmDelete}
                onClose={() => setConfirmDelete(false)}
                title="Apagar cifra?"
                description={`"${form.title}" será apagada permanentemente e removida de todas as playlists.`}
                confirmText="Apagar"
                onConfirm={async () => {
                    try {
                        await adminApi.deleteMusic(id!);
                        toast('Cifra apagada', 'success');
                        navigate('/admin/musics');
                    } catch (e) { toast(errorMessage(e), 'error'); }
                }}
            />
        </>
    );
};
