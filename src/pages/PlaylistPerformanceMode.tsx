import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { StageMode } from '../components/cifra/StageMode';

/** Modo palco de uma playlist: as músicas na ordem do repertório, cada uma no tom definido para ela. */
export const PlaylistPerformanceMode = () => {
    const { id } = useParams<{ id: string }>();
    const { playlists, fetchPlaylist } = useStore();
    const [index, setIndex] = useState(0);

    useEffect(() => { if (id) fetchPlaylist(id); }, [id, fetchPlaylist]);

    const playlist = playlists.find(p => p.id === id);
    const songs = useMemo(
        () => (playlist?.musics ?? []).filter(m => m.content != null).map(cifra => ({ cifra, playlistKey: cifra.playlistKey })),
        [playlist?.musics],
    );

    if (!playlist) return <div className="min-h-screen flex items-center justify-center bg-white dark:bg-black text-gray-500 dark:text-gray-300">Carregando playlist...</div>;
    if (!songs.length) return <div className="min-h-screen flex items-center justify-center bg-white dark:bg-black text-gray-500 dark:text-gray-300">Nenhuma música nesta playlist.</div>;

    return <StageMode songs={songs} index={Math.min(index, songs.length - 1)} onIndexChange={setIndex} setTitle={playlist.title} />;
};
