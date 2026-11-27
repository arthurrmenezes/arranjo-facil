import { useState } from 'react';
import api from '../../services/api';
import { useStore } from '../../store/useStore';
import { useToast } from '../ui/Toast';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

const messageOf = (error: unknown, fallback: string) => {
    const data = (error as { response?: { data?: unknown } })?.response?.data;
    return typeof data === 'string' && data ? data : fallback;
};

/**
 * Troca a senha de quem está logado. Quem entrou só com o Google ainda não tem senha:
 * nesse caso o campo "senha atual" some e a senha criada passa a valer também.
 */
export const ChangePassword = ({ hasPassword }: { hasPassword: boolean }) => {
    const { login } = useStore();
    const { toast } = useToast();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (next !== confirm) { toast('A confirmação não é igual à nova senha.', 'error'); return; }
        setBusy(true);
        try {
            const res = await api.post('/auth/change-password', { currentPassword: hasPassword ? current : null, newPassword: next });
            // Os outros aparelhos saem da conta; este recebe uma sessão nova e continua logado
            login(res.data.token, res.data.refreshToken, res.data.user);
            setCurrent(''); setNext(''); setConfirm('');
            toast(hasPassword ? 'Senha alterada. Os outros aparelhos foram desconectados.' : 'Senha criada. Agora você também pode entrar com e-mail e senha.', 'success');
        } catch (error) {
            toast(messageOf(error, 'Não foi possível alterar a senha.'), 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-3">
            <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">{hasPassword ? 'Alterar senha' : 'Criar uma senha'}</h3>
            {!hasPassword && <p className="text-xs text-gray-500">Você entra com o Google. Crie uma senha se quiser poder entrar também com e-mail e senha.</p>}
            {hasPassword && (
                <Input label="Senha atual" type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} required />
            )}
            <Input label="Nova senha" type="password" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} required minLength={8} />
            <Input label="Repita a nova senha" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} required />
            <Button type="submit" size="sm" disabled={busy} isLoading={busy}>{hasPassword ? 'Alterar senha' : 'Criar senha'}</Button>
        </form>
    );
};
