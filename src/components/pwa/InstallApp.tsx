import { useEffect, useState } from 'react';
import { Download, Share, SquarePlus, X, WifiOff } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useOnline, usePwaInstall } from '../../lib/pwa';
import { cn } from '../../lib/utils';

const DISMISS_KEY = 'pwa:dismissed';
const DISMISS_DAYS = 30;

const wasDismissed = () => {
    try { return Date.now() - Number(localStorage.getItem(DISMISS_KEY) || 0) < DISMISS_DAYS * 86_400_000; } catch { return false; }
};

/** Passo a passo do iPhone: lá não existe botão de instalar, é pelo menu Compartilhar do Safari. */
export const IOSInstallSteps = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => (
    <Modal isOpen={isOpen} onClose={onClose} title="Instalar no iPhone" size="sm" footer={<Button onClick={onClose}>Entendi</Button>}>
        <ol className="space-y-4 text-sm text-gray-700 dark:text-gray-300">
            <li className="flex gap-3 items-start">
                <span className="shrink-0 h-6 w-6 rounded-full bg-primary-600 text-white text-xs font-bold flex items-center justify-center">1</span>
                <span>No Safari, toque em <b>Compartilhar</b> <Share className="inline h-4 w-4 -mt-1 text-primary-600" aria-label="ícone de compartilhar" /> na barra de baixo (ou no topo, no iPad).</span>
            </li>
            <li className="flex gap-3 items-start">
                <span className="shrink-0 h-6 w-6 rounded-full bg-primary-600 text-white text-xs font-bold flex items-center justify-center">2</span>
                <span>Role a lista e toque em <b>Adicionar à Tela de Início</b> <SquarePlus className="inline h-4 w-4 -mt-1 text-primary-600" aria-label="ícone de adicionar" />.</span>
            </li>
            <li className="flex gap-3 items-start">
                <span className="shrink-0 h-6 w-6 rounded-full bg-primary-600 text-white text-xs font-bold flex items-center justify-center">3</span>
                <span>Toque em <b>Adicionar</b>. O Arranjo Fácil aparece como um app, abre em tela cheia e funciona sem internet nas músicas e playlists que você já abriu.</span>
            </li>
        </ol>
    </Modal>
);

/** Usa o jeito certo de instalar em cada aparelho. */
export function useInstallAction() {
    const { mode, promptInstall } = usePwaInstall();
    const [iosOpen, setIosOpen] = useState(false);
    const install = () => { if (mode === 'ios') setIosOpen(true); else void promptInstall(); };
    const steps = <IOSInstallSteps isOpen={iosOpen} onClose={() => setIosOpen(false)} />;
    return { canInstall: mode !== null, install, steps };
}

/** Convite discreto no celular para instalar o app. Some ao instalar ou ao fechar (volta em 30 dias). */
export const InstallBanner = () => {
    const { canInstall, install, steps } = useInstallAction();
    const [hidden, setHidden] = useState(wasDismissed);
    const [ready, setReady] = useState(false);

    // Não aparece de cara: deixa a pessoa ver o site primeiro
    useEffect(() => { const t = window.setTimeout(() => setReady(true), 4000); return () => window.clearTimeout(t); }, []);

    const dismiss = () => {
        setHidden(true);
        try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* sem storage */ }
    };

    return (
        <>
            {canInstall && ready && !hidden && (
                <div className="md:hidden fixed inset-x-3 bottom-3 z-40 animate-fade-in" role="region" aria-label="Instalar o app">
                    <div className="flex items-center gap-3 rounded-2xl border border-gray-200 dark:border-dark-border bg-white/95 dark:bg-dark-surface/95 backdrop-blur p-3 shadow-lift">
                        <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-xl shrink-0" />
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-gray-900 dark:text-white">Instale o Arranjo Fácil</p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Abre como app e toca sem internet.</p>
                        </div>
                        <Button size="sm" onClick={install}>Instalar</Button>
                        <button type="button" onClick={dismiss} className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200" aria-label="Agora não">
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            )}
            {steps}
        </>
    );
};

/** Botão "Instalar app" (menu do celular, rodapé). Não aparece se já estiver instalado ou se o navegador não deixar. */
export const InstallButton = ({ className }: { className?: string }) => {
    const { canInstall, install, steps } = useInstallAction();
    if (!canInstall) return steps;
    return (
        <>
            <button type="button" onClick={install} className={className}>
                <Download className="h-5 w-5" /> Instalar app
            </button>
            {steps}
        </>
    );
};

/** Faixa fina quando a internet cai: o app segue com o que já está salvo no aparelho. */
export const OfflineBar = () => {
    const online = useOnline();
    if (online) return null;
    return (
        <div role="status" className={cn('relative z-50 flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-medium',
            'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200')}>
            <WifiOff className="h-3.5 w-3.5" /> Sem internet. Você vê as músicas e playlists que já abriu neste aparelho.
        </div>
    );
};
