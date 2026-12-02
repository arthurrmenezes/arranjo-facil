import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { StageMode } from '../components/cifra/StageMode';

/** Modo palco de uma música só. */
export const PerformanceMode = () => {
    const { id } = useParams<{ id: string }>();
    const { cifras, fetchCifra } = useStore();

    // A cifra completa vem da API (ou da cópia offline). Sem isto, abrir o link direto ou recarregar deixava a tela em branco.
    useEffect(() => { if (id) fetchCifra(id); }, [id, fetchCifra]);

    const cifra = cifras.find(c => c.id === id);
    if (!cifra || cifra.content == null) {
        return <div className="min-h-screen flex items-center justify-center bg-white dark:bg-black text-gray-500 dark:text-gray-300">Carregando cifra...</div>;
    }

    return <StageMode songs={[{ cifra }]} index={0} onIndexChange={() => {}} />;
};
