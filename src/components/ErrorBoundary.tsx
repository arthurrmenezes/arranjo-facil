import { Component, type ErrorInfo, type ReactNode } from 'react';

const RELOAD_FLAG = 'chunk-reload-at';

/** Erro de "arquivo da página não encontrado": acontece quando o site foi atualizado com a aba aberta. */
const isChunkError = (e: unknown) =>
    e instanceof Error && /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i.test(e.message);

interface State { error: Error | null }

/**
 * Evita a "tela branca": se uma página quebrar, mostra uma mensagem com opção de recarregar.
 * Se o erro for por versão nova do site, recarrega sozinho (no máximo 1x a cada 30s).
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
    state: State = { error: null };

    static getDerivedStateFromError(error: Error): State {
        return { error };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('[ErrorBoundary]', error, info.componentStack);
        if (isChunkError(error)) {
            try {
                const last = Number(sessionStorage.getItem(RELOAD_FLAG) || 0);
                if (Date.now() - last > 30_000) {
                    sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
                    window.location.reload();
                }
            } catch { /* sem storage: deixa a tela de erro */ }
        }
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="min-h-screen flex items-center justify-center p-6">
                <div className="surface max-w-md w-full p-8 text-center space-y-4">
                    <p className="text-4xl" aria-hidden>🎸</p>
                    <h1 className="text-xl font-bold">Ops, desafinou alguma coisa</h1>
                    <p className="text-gray-500 text-sm">
                        Ocorreu um erro ao abrir esta página. Tente recarregar; se continuar, volte para o início.
                    </p>
                    <div className="flex justify-center gap-3 pt-2">
                        <button onClick={() => window.location.reload()} className="px-4 py-2 rounded-xl bg-primary-600 text-white font-medium hover:bg-primary-700">
                            Recarregar
                        </button>
                        <a href="/" className="px-4 py-2 rounded-xl border border-gray-300 dark:border-dark-border font-medium hover:bg-gray-50 dark:hover:bg-white/5">
                            Ir para o início
                        </a>
                    </div>
                    {import.meta.env.DEV && (
                        <pre className="text-left text-xs text-red-600 bg-red-50 dark:bg-red-900/20 rounded-lg p-3 overflow-auto max-h-40">{this.state.error.message}</pre>
                    )}
                </div>
            </div>
        );
    }
}
