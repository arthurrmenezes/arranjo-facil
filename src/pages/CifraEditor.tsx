import { useState, useEffect, useRef } from 'react';
import { useEscape } from '../lib/useEscape';
import { useParams, useNavigate } from 'react-router-dom';
import { Save, ArrowLeft, Trash2, Upload } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { CifraRenderer } from '../components/cifra/CifraRenderer';
import { useToast } from '../components/ui/Toast';
import { ConfirmModal } from '../components/ui/Modal';
import { CATEGORIES, KEYS, KEYS_MAJOR, KEYS_MINOR, TUNINGS } from '../lib/constants';
import { importCifraText, isChordPro, type ImportedCifra } from '../lib/chordpro';
import { cleanCifraContent } from '../lib/musicUtils';

const selectClass = 'flex h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-surface dark:border-dark-border dark:text-white dark:focus:ring-primary-400 transition-all duration-200';

/** Arquivos que dá para importar. PDF fica de fora: o texto sai sem o alinhamento dos acordes. */
const IMPORT_ACCEPT = '.txt,.text,.cho,.chopro,.chordpro,.crd,.pro,text/plain';


export const CifraEditor = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { cifras, addCifra, updateCifra, currentUser, fetchCifra, deleteCifra } = useStore();
    const { toast } = useToast();

    const isEditing = !!id;
    const existingCifra = cifras.find(c => c.id === id);

    const [title, setTitle] = useState('');
    const [artist, setArtist] = useState('');
    const [originalKey, setOriginalKey] = useState('C');
    const [tuning, setTuning] = useState('E A D G B E');
    const [content, setContent] = useState('');
    const [category, setCategory] = useState('Outros');
    const [visibility, setVisibility] = useState<'public' | 'private'>('public');
    const [tags, setTags] = useState('');
    const [capo, setCapo] = useState(0);
    const [bpm, setBpm] = useState('');
    const [referenceUrl, setReferenceUrl] = useState('');
    const fileInput = useRef<HTMLInputElement>(null);
    const taps = useRef<number[]>([]);
    // Arquivo importado esperando confirmação para trocar o conteúdo já escrito
    const [pendingImport, setPendingImport] = useState<ImportedCifra | null>(null);
    const [isPreview, setIsPreview] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    useEscape(showDeleteModal, () => setShowDeleteModal(false));
    const [errors, setErrors] = useState<{ [key: string]: string }>({});

    useEffect(() => {
        if (isEditing && id) {
            fetchCifra(id);
        }
    }, [isEditing, id, fetchCifra]);

    useEffect(() => {
        if (isEditing && existingCifra) {
            setTitle(existingCifra.title);
            setArtist(existingCifra.artist);
            setOriginalKey(existingCifra.originalKey);
            setTuning(existingCifra.tuning || 'E A D G B E');
            setContent(existingCifra.content ?? '');
            setCategory(existingCifra.category || 'Outros');
            setVisibility(existingCifra.visibility || 'public');
            setTags(existingCifra.tags.join(', '));
            setCapo(existingCifra.capo ?? 0);
            setBpm(existingCifra.bpm ? String(existingCifra.bpm) : '');
            setReferenceUrl(existingCifra.referenceUrl ?? '');
        }
    }, [isEditing, existingCifra]);

    const handleSave = async () => {
        const newErrors: { [key: string]: string } = {};
        if (!title.trim()) newErrors.title = 'O título é obrigatório';
        if (!artist.trim()) newErrors.artist = 'O artista é obrigatório';
        if (!content.trim()) newErrors.content = 'O conteúdo da cifra é obrigatório';
        const bpmValue = bpm.trim() ? Number(bpm) : null;
        if (bpmValue !== null && !(Number.isInteger(bpmValue) && bpmValue >= 30 && bpmValue <= 300)) newErrors.bpm = 'Use um número de 30 a 300';
        if (referenceUrl.trim() && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(referenceUrl.trim())) newErrors.referenceUrl = 'Cole o link completo, começando com https://';

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            toast('Preencha os campos obrigatórios destacados', 'error');
            return;
        }

        if (!currentUser) {
            toast('Você precisa estar logado para salvar', 'error');
            return;
        }

        setIsSaving(true);
        try {
            const cifraData = {
                title,
                artist,
                originalKey,
                tuning,
                content,
                tags: tags.split(',').map(t => t.trim()).filter(Boolean),
                authorId: currentUser.id,
                visibility,
                category,
                capo,
                bpm: bpmValue,
                referenceUrl: referenceUrl.trim() || null,
                views: 0,
            };

            if (isEditing && id) {
                await updateCifra(id, cifraData);
                toast('Cifra atualizada com sucesso!', 'success');
                navigate(`/cifras/${id}`);
            } else {
                const newCifra = await addCifra(cifraData);
                toast('Cifra criada com sucesso!', 'success');
                navigate(`/cifras/${newCifra.id}`);
            }
        } catch {
            toast('Erro ao salvar cifra', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    /** Preenche os campos com o que veio do arquivo ou do texto colado, sem apagar o que a pessoa já digitou. */
    const applyImported = (r: ImportedCifra, replaceContent: boolean) => {
        if (r.title && !title.trim()) setTitle(r.title);
        if (r.artist && !artist.trim()) setArtist(r.artist);
        if (r.key) setOriginalKey(r.key);
        if (r.capo !== undefined) setCapo(r.capo);
        if (r.bpm) setBpm(String(r.bpm));
        if (replaceContent) setContent(r.content);
        if (errors.content) setErrors({ ...errors, content: '' });
        const found = [r.key && `tom ${r.key}`, r.capo ? `capo ${r.capo}` : null, r.bpm && `${r.bpm} BPM`].filter(Boolean);
        if (found.length) toast(`Importado: ${found.join(', ')}`, 'success');
    };

    const handleFile = async (file: File) => {
        if (file.size > 500_000) { toast('Arquivo grande demais para uma cifra', 'error'); return; }
        if (/\.pdf$/i.test(file.name)) { toast('PDF ainda não é aceito: abra o PDF, copie o texto e cole aqui', 'error'); return; }
        const r = importCifraText(await file.text());
        if (!r.content.trim()) { toast('Não encontrei texto nesse arquivo', 'error'); return; }
        if (content.trim()) { setPendingImport(r); return; }
        applyImported(r, true);
    };

    // Colar de outro site: com o campo vazio, aproveita tom, capo e ChordPro; com texto, só limpa o que for colado
    const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        const text = e.clipboardData.getData('text/plain');
        if (!text) return;
        const el = e.currentTarget;
        const replacingAll = !content.trim() || (el.selectionStart === 0 && el.selectionEnd === content.length);
        e.preventDefault();
        if (replacingAll) {
            applyImported(importCifraText(text), true);
            return;
        }
        const piece = isChordPro(text) ? importCifraText(text).content : cleanCifraContent(text).replace(/\t/g, '    ');
        const next = content.slice(0, el.selectionStart) + piece + content.slice(el.selectionEnd);
        const caret = el.selectionStart + piece.length;
        setContent(next);
        requestAnimationFrame(() => el.setSelectionRange(caret, caret));
    };

    // Toque no ritmo da música: a média dos últimos toques vira o BPM
    const tapTempo = () => {
        const now = performance.now();
        const recent = [...taps.current.filter(t => now - t < 3000), now].slice(-8);
        taps.current = recent;
        if (recent.length < 2) return;
        const avg = (recent[recent.length - 1] - recent[0]) / (recent.length - 1);
        const value = Math.round(60000 / avg);
        if (value >= 30 && value <= 300) { setBpm(String(value)); if (errors.bpm) setErrors({ ...errors, bpm: '' }); }
    };

    const handleDelete = async () => {
        if (!id) return;
        try {
            await deleteCifra(id);
            toast('Cifra excluída com sucesso!', 'success');
            navigate('/cifras');
        } catch {
            toast('Erro ao excluir cifra.', 'error');
        }
    };

    return (
        <Layout>
            <div className="max-w-6xl mx-auto h-[calc(100vh-140px)] flex flex-col">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
                            <ArrowLeft className="h-5 w-5" />
                        </Button>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            {isEditing ? 'Editar Cifra' : 'Nova Cifra'}
                        </h1>
                    </div>
                    <div className="flex gap-2">
                        <input
                            ref={fileInput}
                            type="file"
                            accept={IMPORT_ACCEPT}
                            className="hidden"
                            onChange={(e) => { const file = e.target.files?.[0]; if (file) handleFile(file); e.target.value = ''; }}
                        />
                        <Button
                            variant="secondary"
                            leftIcon={<Upload className="h-4 w-4" />}
                            onClick={() => fileInput.current?.click()}
                            title="Importar ChordPro (.cho) ou texto (.txt)"
                        >
                            <span className="hidden sm:inline">Importar</span>
                        </Button>
                        {isEditing && (
                            <Button
                                variant="secondary"
                                className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                leftIcon={<Trash2 className="h-4 w-4" />}
                                onClick={() => setShowDeleteModal(true)}
                            >
                                Excluir
                            </Button>
                        )}
                        <Button
                            variant="secondary"
                            onClick={() => setIsPreview(!isPreview)}
                            className="md:hidden"
                        >
                            {isPreview ? 'Editar' : 'Preview'}
                        </Button>
                        <Button leftIcon={<Save className="h-4 w-4" />} onClick={handleSave} isLoading={isSaving}>
                            {isSaving ? 'Salvando...' : 'Salvar'}
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 min-h-0">
                    {/* Editor Column */}
                    <div className={`flex flex-col gap-4 overflow-y-auto pr-2 ${isPreview ? 'hidden md:flex' : 'flex'}`}>
                        <div className="grid grid-cols-2 gap-4">
                            <Input
                                label="Título"
                                value={title}
                                onChange={(e) => {
                                    setTitle(e.target.value);
                                    if (errors.title) setErrors({ ...errors, title: '' });
                                }}
                                placeholder="Nome da música"
                                error={errors.title}
                            />
                            <Input
                                label="Artista"
                                value={artist}
                                onChange={(e) => {
                                    setArtist(e.target.value);
                                    if (errors.artist) setErrors({ ...errors, artist: '' });
                                }}
                                placeholder="Nome do artista"
                                error={errors.artist}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                    Tom Original
                                </label>
                                <select
                                    value={originalKey}
                                    onChange={(e) => setOriginalKey(e.target.value)}
                                    className="flex h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-surface dark:border-dark-border dark:text-white dark:focus:ring-primary-400 transition-all duration-200"
                                >
                                    {/* Cifras antigas podem ter um tom fora da lista (ex.: C#): ele continua aparecendo */}
                                    {!KEYS.includes(originalKey) && <option value={originalKey}>{originalKey}</option>}
                                    <optgroup label="Tons maiores">
                                        {KEYS_MAJOR.map((key) => <option key={key} value={key}>{key}</option>)}
                                    </optgroup>
                                    <optgroup label="Tons menores">
                                        {KEYS_MINOR.map((key) => <option key={key} value={key}>{key}</option>)}
                                    </optgroup>
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                    Afinação
                                </label>
                                <select
                                    value={tuning}
                                    onChange={(e) => setTuning(e.target.value)}
                                    className="flex h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-surface dark:border-dark-border dark:text-white dark:focus:ring-primary-400 transition-all duration-200"
                                >
                                    {TUNINGS.map((t) => (
                                        <option key={t} value={t}>
                                            {t}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                    Categoria
                                </label>
                                <select
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value)}
                                    className="flex h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-surface dark:border-dark-border dark:text-white dark:focus:ring-primary-400 transition-all duration-200"
                                >
                                    {CATEGORIES.map((cat) => (
                                        <option key={cat} value={cat}>
                                            {cat}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                    Visibilidade
                                </label>
                                <select
                                    value={visibility}
                                    onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
                                    className="flex h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-surface dark:border-dark-border dark:text-white dark:focus:ring-primary-400 transition-all duration-200"
                                >
                                    <option value="public">Pública</option>
                                    <option value="private">Privada</option>
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="capo" className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                    Capotraste
                                </label>
                                <select id="capo" value={capo} onChange={(e) => setCapo(Number(e.target.value))} className={selectClass}>
                                    <option value={0}>Sem capo</option>
                                    {Array.from({ length: 11 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}ª casa</option>)}
                                </select>
                                <p className="text-xs text-gray-500 dark:text-gray-400">Casa em que os acordes escritos são tocados.</p>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="bpm" className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                    BPM (andamento)
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        id="bpm"
                                        type="number"
                                        inputMode="numeric"
                                        min={30}
                                        max={300}
                                        value={bpm}
                                        onChange={(e) => { setBpm(e.target.value); if (errors.bpm) setErrors({ ...errors, bpm: '' }); }}
                                        placeholder="Ex.: 76"
                                        className={`${selectClass} ${errors.bpm ? 'border-red-500' : ''}`}
                                    />
                                    <Button variant="secondary" type="button" onClick={tapTempo} title="Toque no ritmo da música para medir o BPM">
                                        Tap
                                    </Button>
                                </div>
                                {errors.bpm && <p className="text-xs text-red-500">{errors.bpm}</p>}
                            </div>
                        </div>

                        <Input
                            label="Link de referência (YouTube, Spotify...)"
                            value={referenceUrl}
                            onChange={(e) => { setReferenceUrl(e.target.value); if (errors.referenceUrl) setErrors({ ...errors, referenceUrl: '' }); }}
                            placeholder="https://www.youtube.com/watch?v=..."
                            error={errors.referenceUrl}
                            inputMode="url"
                        />

                        <div className="flex-1 flex flex-col shrink-0">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                Conteúdo
                                <span className="font-normal text-gray-500 dark:text-gray-400"> · cole de qualquer site ou importe um arquivo; tom e capo são reconhecidos</span>
                            </label>
                            <textarea
                                className={`flex-1 min-h-[70vh] w-full p-4 font-mono text-[15px] leading-relaxed bg-white border rounded-lg focus:outline-none focus:ring-2 resize-y dark:bg-dark-surface dark:text-white ${errors.content
                                    ? 'border-red-500 focus:ring-red-500'
                                    : 'border-gray-300 focus:ring-primary-500 dark:border-dark-border'
                                    }`}
                                value={content}
                                onPaste={handlePaste}
                                spellCheck={false}
                                onChange={(e) => {
                                    setContent(e.target.value);
                                    if (errors.content) setErrors({ ...errors, content: '' });
                                }}
                                placeholder={['[Intro]', 'G        D', 'Noite feliz, noite feliz', '', 'ou com os acordes no meio da letra:', 'Noite [G]feliz, noite [D]feliz'].join('\n')}
                            />
                            {errors.content && <p className="text-sm text-red-500 mt-1">{errors.content}</p>}
                        </div>
                    </div>

                    {/* Preview Column */}
                    <div className={`flex flex-col bg-gray-50 dark:bg-white/5 rounded-xl border border-gray-100 dark:border-dark-border overflow-hidden ${!isPreview ? 'hidden md:flex' : 'flex'}`}>
                        <div className="p-4 border-b border-gray-100 dark:border-dark-border bg-white dark:bg-dark-surface">
                            <h3 className="font-semibold text-gray-900 dark:text-white">Preview</h3>
                        </div>
                        <div className="flex-1 p-6 overflow-y-auto">
                            <h2 className="text-xl font-bold mb-1">{title || 'Título da Música'}</h2>
                            <p className="text-primary-600 font-medium mb-4">{artist || 'Artista'}</p>
                            <CifraRenderer content={content} />
                        </div>
                    </div>
                </div>
            </div>

            <ConfirmModal
                isOpen={!!pendingImport}
                onClose={() => setPendingImport(null)}
                onConfirm={() => { if (pendingImport) applyImported(pendingImport, true); setPendingImport(null); }}
                title="Trocar o conteúdo?"
                description="O texto que está no editor será substituído pelo do arquivo."
                confirmText="Trocar"
                variant="primary"
            />

            {/* Delete Confirmation Modal */}
            {showDeleteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="bg-white dark:bg-dark-surface rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
                        <h3 className="text-xl font-bold text-gray-900 dark:text-white">Excluir Cifra?</h3>
                        <p className="text-gray-500 dark:text-gray-400">
                            Tem certeza que deseja excluir esta cifra? Esta ação não pode ser desfeita.
                        </p>
                        <div className="flex justify-end gap-3">
                            <Button variant="ghost" onClick={() => setShowDeleteModal(false)}>
                                Cancelar
                            </Button>
                            <Button
                                className="bg-red-600 hover:bg-red-700 text-white"
                                onClick={handleDelete}
                            >
                                Excluir
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </Layout>
    );
};
