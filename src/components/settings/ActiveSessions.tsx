import { useEffect, useState } from 'react';
import { Laptop, LogOut, Smartphone } from 'lucide-react';
import api from '../../services/api';
import { useStore } from '../../store/useStore';
import { useToast } from '../ui/Toast';
import { Button } from '../ui/Button';

interface Session { id: string; userAgent?: string; createdAt: string; lastUsedAt: string }

/** Nome amigável a partir do navegador informado pela sessão. */
const describe = (ua?: string) => {
    if (!ua) return { label: 'Aparelho desconhecido', mobile: false };
    const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Outro sistema';
    const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
    return { label: `${browser} no ${os}`, mobile: /iPhone|iPad|Android|Mobile/.test(ua) };
};

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Aparelhos conectados à conta, com opção de encerrar um ou todos. */
export const ActiveSessions = () => {
    const { logout } = useStore();
    const { toast } = useToast();
    const [sessions, setSessions] = useState<Session[] | null>(null);
    const [busy, setBusy] = useState(false);

    const load = () => api.get<Session[]>('/auth/sessions').then(r => setSessions(r.data)).catch(() => setSessions([]));
    useEffect(() => { load(); }, []);

    const revoke = async (id: string) => {
        try {
            await api.delete(`/auth/sessions/${id}`);
            toast('Aparelho desconectado', 'success');
            load();
        } catch {
            toast('Não foi possível desconectar o aparelho', 'error');
        }
    };

    const logoutAll = async () => {
        setBusy(true);
        try {
            await api.post('/auth/logout-all');
            toast('Você saiu de todos os aparelhos', 'success');
            logout();
            window.location.href = '/login';
        } catch {
            toast('Não foi possível sair de todos os aparelhos', 'error');
            setBusy(false);
        }
    };

    return (
        <div className="space-y-3">
            <div>
                <h3 className="text-sm font-semibold">Aparelhos conectados</h3>
                <p className="text-xs text-gray-500">Se não reconhecer algum, desconecte e troque sua senha.</p>
            </div>
            {sessions === null && <div className="h-12 rounded-xl bg-black/[0.04] dark:bg-white/5 animate-pulse" />}
            {sessions?.length === 0 && <p className="text-sm text-gray-500">Nenhum aparelho encontrado.</p>}
            <ul className="space-y-2">
                {sessions?.map(s => {
                    const d = describe(s.userAgent);
                    const Icon = d.mobile ? Smartphone : Laptop;
                    return (
                        <li key={s.id} className="flex items-center gap-3 rounded-xl border border-gray-100 dark:border-dark-border px-3 py-2.5">
                            <Icon className="h-5 w-5 text-gray-400 shrink-0" aria-hidden />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium truncate">{d.label}</p>
                                <p className="text-xs text-gray-500">Último uso: {when(s.lastUsedAt)} · conectado em {when(s.createdAt)}</p>
                            </div>
                            <button onClick={() => revoke(s.id)} className="text-xs font-medium text-red-600 hover:underline shrink-0">Desconectar</button>
                        </li>
                    );
                })}
            </ul>
            <Button variant="outline" size="sm" leftIcon={<LogOut className="h-4 w-4" />} onClick={logoutAll} isLoading={busy}>
                Sair de todos os aparelhos
            </Button>
        </div>
    );
};
