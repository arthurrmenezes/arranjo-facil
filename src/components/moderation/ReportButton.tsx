import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Flag } from 'lucide-react';
import api from '../../services/api';
import { useStore } from '../../store/useStore';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export const REPORT_REASONS: { value: string; label: string; hint: string }[] = [
    { value: 'spam', label: 'Spam ou propaganda', hint: 'Conteúdo repetido, links suspeitos, divulgação' },
    { value: 'ofensivo', label: 'Conteúdo ofensivo', hint: 'Ódio, discriminação, violência, conteúdo sexual' },
    { value: 'assedio', label: 'Assédio ou ataque pessoal', hint: 'Ataques, ameaças ou exposição de alguém' },
    { value: 'conteudo_falso', label: 'Não é uma cifra / conteúdo falso', hint: 'Trollagem, texto aleatório, cifra propositalmente errada' },
    { value: 'direitos_autorais', label: 'Direitos autorais', hint: 'Você é titular e não autorizou a publicação' },
    { value: 'outro', label: 'Outro', hint: 'Descreva abaixo' },
];

interface Props {
    targetType: 'music' | 'playlist' | 'user';
    targetId: string;
    /** "icon" mostra só a bandeira; "button" mostra botão com texto */
    variant?: 'icon' | 'button';
}

export const ReportButton = ({ targetType, targetId, variant = 'button' }: Props) => {
    const { isAuthenticated } = useStore();
    const { toast } = useToast();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [details, setDetails] = useState('');
    const [sending, setSending] = useState(false);

    const label = { music: 'esta cifra', playlist: 'esta playlist', user: 'este perfil' }[targetType];

    const openModal = () => {
        if (!isAuthenticated) {
            toast('Entre na sua conta para denunciar', 'info');
            navigate('/login');
            return;
        }
        setOpen(true);
    };

    const submit = async () => {
        setSending(true);
        try {
            const r = await api.post('/reports', { targetType, targetId, reason, details: details.trim() || undefined });
            toast(r.data?.message ?? 'Denúncia enviada', 'success');
            setOpen(false);
            setReason('');
            setDetails('');
        } catch (e: any) {
            toast(typeof e?.response?.data === 'string' ? e.response.data : 'Não foi possível enviar a denúncia', 'error');
        } finally {
            setSending(false);
        }
    };

    return (
        <>
            {variant === 'icon' ? (
                <button onClick={openModal} className="p-2 text-gray-400 hover:text-red-500 rounded-lg" title={`Denunciar ${label}`} aria-label={`Denunciar ${label}`}>
                    <Flag className="h-4 w-4" />
                </button>
            ) : (
                <Button variant="ghost" size="sm" leftIcon={<Flag className="h-4 w-4" />} onClick={openModal} className="text-gray-500 hover:text-red-600">
                    Denunciar
                </Button>
            )}

            <Modal
                isOpen={open}
                onClose={() => setOpen(false)}
                title={`Denunciar ${label}`}
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
                        <Button variant="danger" disabled={!reason || (reason === 'outro' && !details.trim())} isLoading={sending} onClick={submit}>
                            Enviar denúncia
                        </Button>
                    </>
                }
            >
                <div className="space-y-3">
                    <p className="text-sm text-gray-500">
                        Por que {label} viola as <Link to="/politicas/diretrizes" target="_blank" className="text-primary-600 hover:underline">Diretrizes da Comunidade</Link>?
                    </p>
                    {REPORT_REASONS.map(r => (
                        <label key={r.value} className={`flex gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${reason === r.value ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20' : 'border-gray-200 dark:border-dark-border hover:bg-gray-50 dark:hover:bg-white/5'}`}>
                            <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="mt-1" />
                            <span>
                                <span className="block text-sm font-medium">{r.label}</span>
                                <span className="block text-xs text-gray-500">{r.hint}</span>
                            </span>
                        </label>
                    ))}
                    <textarea
                        className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-dark-surface dark:border-dark-border dark:text-white"
                        rows={3}
                        maxLength={1000}
                        placeholder="Detalhes (opcional)"
                        value={details}
                        onChange={e => setDetails(e.target.value)}
                    />
                    <p className="text-xs text-gray-500">Denúncias falsas ou em massa também violam as diretrizes.</p>
                </div>
            </Modal>
        </>
    );
};
