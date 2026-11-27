import { useState } from 'react';
import api from '../../services/api';
import { useToast } from '../ui/Toast';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

const messageOf = (error: unknown, fallback: string) => {
    const data = (error as { response?: { data?: unknown } })?.response?.data;
    return typeof data === 'string' && data ? data : fallback;
};

/** Troca de e-mail em duas etapas: pede aqui, confirma pelo link enviado ao NOVO endereço. */
export const ChangeEmail = ({ currentEmail, hasPassword }: { currentEmail: string; hasPassword: boolean }) => {
    const { toast } = useToast();
    const [open, setOpen] = useState(false);
    const [newEmail, setNewEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [sentTo, setSentTo] = useState<string | null>(null);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            await api.post('/auth/change-email', { newEmail: newEmail.trim(), password: hasPassword ? password : null });
            setSentTo(newEmail.trim());
            setNewEmail(''); setPassword(''); setOpen(false);
        } catch (error) {
            toast(messageOf(error, 'Não foi possível pedir a troca de e-mail.'), 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-3">
            <div className="flex items-end gap-3">
                <div className="flex-1">
                    <Input label="E-mail" value={currentEmail} readOnly disabled className="opacity-60 cursor-not-allowed" />
                </div>
                {!open && <Button type="button" size="sm" variant="secondary" onClick={() => { setOpen(true); setSentTo(null); }}>Alterar e-mail</Button>}
            </div>

            {sentTo && (
                <p className="text-sm rounded-lg bg-primary-50 dark:bg-primary-900/20 text-primary-800 dark:text-primary-200 px-3 py-2">
                    Enviamos um link para <b>{sentTo}</b>. A troca só vale depois que você abrir o link. Seu e-mail atual continua valendo até lá.
                </p>
            )}

            {open && (
                <form onSubmit={submit} className="space-y-3 rounded-lg border border-gray-200 dark:border-dark-border p-4">
                    <Input label="Novo e-mail" type="email" autoComplete="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} required />
                    {hasPassword && (
                        <Input label="Sua senha (para confirmar que é você)" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
                    )}
                    <div className="flex gap-2">
                        <Button type="submit" size="sm" disabled={busy} isLoading={busy}>Enviar link de confirmação</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
                    </div>
                </form>
            )}
        </div>
    );
};
