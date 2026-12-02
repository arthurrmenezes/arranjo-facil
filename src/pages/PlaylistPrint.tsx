import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui/Button';
import { CifraRenderer } from '../components/cifra/CifraRenderer';
import { flatsFor, getSemitoneDifference, transposeKey } from '../lib/musicUtils';
import { usePageTitle } from '../lib/usePageTitle';

/**
 * Repertório pronto para imprimir ou salvar em PDF (no diálogo de impressão, escolha "Salvar como PDF").
 * Cada música sai no tom definido para a playlist. Sempre em fundo claro, mesmo com o site no modo escuro.
 */
export const PlaylistPrint = () => {
    const { id } = useParams<{ id: string }>();
    const { playlists, fetchPlaylist } = useStore();
    const [fontSize, setFontSize] = useState(13);
    const [pagePerSong, setPagePerSong] = useState(true);
    const [columns, setColumns] = useState(1);

    useEffect(() => { if (id) fetchPlaylist(id); }, [id, fetchPlaylist]);

    // O modo escuro não faz sentido no papel: tira a classe enquanto esta página está aberta
    useEffect(() => {
        const root = document.documentElement;
        const wasDark = root.classList.contains('dark');
        root.classList.remove('dark');
        return () => { if (wasDark) root.classList.add('dark'); };
    }, []);

    const playlist = playlists.find(p => p.id === id);
    usePageTitle(playlist ? `${playlist.title} – repertório` : null);
    const musics = playlist?.musics ?? [];

    if (!playlist) return <div className="min-h-screen flex items-center justify-center bg-white text-gray-700">Carregando repertório...</div>;

    return (
        <div className="min-h-screen bg-white text-gray-900">
            <style>{`@media print { @page { margin: 14mm; } body { background: #fff !important; } }`}</style>

            {/* Barra de opções: não sai na impressão */}
            <div className="print:hidden sticky top-0 z-10 border-b border-gray-200 bg-white/95 backdrop-blur">
                <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
                    <Link to={`/playlists/${playlist.id}`} className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
                        <ArrowLeft className="h-4 w-4" /> Voltar
                    </Link>
                    <div className="flex-1" />
                    <label className="text-sm text-gray-700 flex items-center gap-2">
                        Tamanho
                        <input type="range" min={10} max={20} value={fontSize} onChange={e => setFontSize(+e.target.value)} />
                    </label>
                    <label className="text-sm text-gray-700 flex items-center gap-2">
                        Colunas
                        <select value={columns} onChange={e => setColumns(+e.target.value)} className="border border-gray-300 rounded px-1 py-0.5 bg-white">
                            <option value={1}>1</option>
                            <option value={2}>2</option>
                        </select>
                    </label>
                    <label className="text-sm text-gray-700 flex items-center gap-2">
                        <input type="checkbox" checked={pagePerSong} onChange={e => setPagePerSong(e.target.checked)} />
                        Uma música por página
                    </label>
                    <Button size="sm" leftIcon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>Imprimir / PDF</Button>
                </div>
            </div>

            <div className="max-w-4xl mx-auto px-4 py-6 print:p-0">
                <header className="mb-6 pb-3 border-b-2 border-gray-900">
                    <h1 className="text-2xl font-bold break-words">{playlist.title}</h1>
                    <p className="text-sm text-gray-600">
                        {musics.length} {musics.length === 1 ? 'música' : 'músicas'}
                        {playlist.author?.name ? ` · ${playlist.author.name}` : ''}
                    </p>
                    {playlist.description && <p className="text-sm text-gray-700 mt-1 break-words">{playlist.description}</p>}
                    {/* Índice do repertório */}
                    <ol className="mt-3 text-sm text-gray-800 list-decimal list-inside columns-2 gap-6 break-words">
                        {musics.map(m => (
                            <li key={m.id} className="break-inside-avoid">{m.title}{m.artist ? <span className="text-gray-500"> – {m.artist}</span> : null}</li>
                        ))}
                    </ol>
                </header>

                {musics.map((m, i) => {
                    const semitones = m.playlistKey ? getSemitoneDifference(m.originalKey, m.playlistKey) : 0;
                    const key = transposeKey(m.originalKey, semitones);
                    return (
                        <section key={m.id} className={`mb-8 ${pagePerSong && i > 0 ? 'print:break-before-page' : ''} print:break-inside-avoid-page`}>
                            <div className="flex items-baseline justify-between gap-4 border-b border-gray-300 pb-1 mb-3">
                                <h2 className="text-lg font-bold min-w-0 break-words">{i + 1}. {m.title}</h2>
                                <span className="text-sm text-gray-600 text-right shrink-0 max-w-[45%] break-words">{m.artist} · Tom {key}</span>
                            </div>
                            <div style={{ columnCount: columns, columnGap: '2rem' }}>
                                <CifraRenderer content={m.content} transpose={semitones} flats={flatsFor(m.originalKey, semitones)} fontSize={fontSize} />
                            </div>
                        </section>
                    );
                })}
            </div>
        </div>
    );
};
