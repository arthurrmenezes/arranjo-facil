import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, ChevronDown, Lock, MonitorSmartphone, Play, Share2, Minus, Plus } from 'lucide-react';
import { useStore } from '../store/useStore';
import api from '../services/api';
import type { Cifra, Playlist, User } from '../types';
import { Layout } from '../components/layout/Layout';
import { Avatar } from '../components/ui/Avatar';
import { Cover } from '../components/ui/Cover';
import { KeyChip } from '../components/ui/KeyChip';
import { ScrollRow } from '../components/ui/ScrollRow';
import { Reveal } from '../components/ui/Reveal';
import { CifraRenderer } from '../components/cifra/CifraRenderer';
import { profilePath } from '../lib/media';
import { transposeChord, transposeKey, flatsFor } from '../lib/musicUtils';
import { cn } from '../lib/utils';

interface HomeData {
    topMusics: Cifra[];
    allTimeMusics?: Cifra[];
    topPlaylists: Playlist[];
    topUsers: User[];
}

const HOME_CACHE_KEY = 'home-cache-v3';
const readCachedHome = (): HomeData | null => {
    try {
        const raw = localStorage.getItem(HOME_CACHE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

/** Cores do pódio: ouro, prata e bronze para o 1º, 2º e 3º lugar. */
const PODIUM = [
    'text-amber-500 dark:text-amber-400',
    'text-slate-400 dark:text-slate-300',
    'text-orange-700 dark:text-orange-500',
];

const INK_BTN = 'inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-[#0f1412] text-white font-semibold hover:bg-black active:scale-[0.98] transition dark:bg-white dark:text-[#0f1412]';
const GHOST_BTN = 'inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full border border-black/10 bg-white/60 font-semibold hover:bg-white active:scale-[0.98] transition dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10';
const CARD = 'rounded-3xl border border-black/[0.06] bg-white shadow-[0_1px_2px_rgba(15,20,18,.04)] dark:bg-dark-surface dark:border-white/10';

const Skeleton = ({ className }: { className?: string }) => (
    <div className={cn('rounded-2xl bg-black/[0.05] dark:bg-white/5 animate-pulse', className)} aria-hidden />
);

const SectionTitle = ({ eyebrow, title, to, linkLabel = 'Ver tudo' }: { eyebrow: string; title: string; to?: string; linkLabel?: string }) => (
    <div className="flex items-end justify-between gap-4 mb-6">
        <div>
            <p className="text-sm font-medium text-primary-700 dark:text-primary-300">{eyebrow}</p>
            <h2 className="text-3xl md:text-4xl font-black mt-1">{title}</h2>
        </div>
        {to && (
            <Link to={to} className="group text-sm font-semibold flex items-center gap-1 shrink-0 text-gray-600 hover:text-[#0f1412] dark:text-gray-300 dark:hover:text-white">
                {linkLabel} <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
            </Link>
        )}
    </div>
);

export const Home = () => {
    const { currentUser } = useStore();
    // Uma única chamada (com cache no servidor). A última resposta fica guardada no navegador
    // para a página aparecer instantaneamente na próxima visita, enquanto atualiza em segundo plano.
    const [home, setHome] = useState<HomeData | null>(readCachedHome);

    useEffect(() => {
        let alive = true;
        api.get<HomeData>('/home')
            .then(r => {
                if (!alive) return;
                setHome(r.data);
                try { localStorage.setItem(HOME_CACHE_KEY, JSON.stringify(r.data)); } catch { /* sem storage */ }
            })
            .catch(() => alive && setHome(h => h ?? { topMusics: [], topPlaylists: [], topUsers: [] }));
        return () => { alive = false; };
    }, []);

    const loading = home === null;
    const topCifras = home?.topMusics ?? [];
    const topPlaylists = home?.topPlaylists ?? [];
    const topProfiles = home?.topUsers ?? [];
    const allTime = home?.allTimeMusics ?? [];

    return (
        <Layout>
            <div className="space-y-24 md:space-y-32 pb-8">
                {currentUser ? (
                    <section className="mb-6 md:mb-8 pt-4">
                        <h1 className="text-4xl md:text-5xl font-black">arranjo<span className="text-primary-600 dark:text-primary-400">fácil</span></h1>
                        <p className="text-gray-500 mt-2 text-lg">O que vamos tocar hoje?</p>
                    </section>
                ) : (
                    <Hero />
                )}

                {/* Em alta + Músicos em destaque */}
                <section className="grid lg:grid-cols-5 gap-10">
                    <Reveal className="lg:col-span-3">
                        <SectionTitle eyebrow="Em alta" title="Cifras mais tocadas" to="/cifras/top" />
                        <ol className={cn(CARD, 'divide-y divide-black/[0.05] dark:divide-white/10 overflow-hidden')}>
                            {loading && Array.from({ length: 5 }).map((_, i) => <li key={i} className="p-4"><Skeleton className="h-10" /></li>)}
                            {!loading && topCifras.length === 0 && <li className="p-8 text-center text-gray-500">Nenhuma cifra pública ainda.</li>}
                            {topCifras.map((cifra, index) => (
                                <li key={cifra.id}>
                                    <Link to={`/cifras/${cifra.id}`} className="group flex items-center gap-4 px-5 py-4 hover:bg-black/[0.02] dark:hover:bg-white/5 transition-colors">
                                        <span className={cn('text-2xl font-black w-7 text-center tabular-nums', PODIUM[index] ?? 'text-gray-300 dark:text-gray-600')}>
                                            {index + 1}
                                        </span>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-bold truncate group-hover:text-primary-700 dark:group-hover:text-primary-300">{cifra.title}</p>
                                            <p className="text-sm text-gray-500 truncate">{cifra.artist} · {cifra.category}</p>
                                        </div>
                                        <KeyChip value={cifra.originalKey} />
                                        <span className="hidden sm:flex items-center justify-center h-9 w-9 rounded-full bg-[#0f1412] text-white dark:bg-white dark:text-[#0f1412] opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden>
                                            <Play className="h-4 w-4 ml-0.5" />
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ol>
                    </Reveal>

                    <Reveal className="lg:col-span-2" delay={100}>
                        <SectionTitle eyebrow="Comunidade" title="Músicos em destaque" />
                        <div className={cn(CARD, 'p-2')}>
                            {loading && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 m-2" />)}
                            {!loading && topProfiles.length === 0 && <p className="p-6 text-center text-gray-500">Ninguém por aqui ainda.</p>}
                            {topProfiles.map(user => (
                                <Link key={user.id} to={profilePath(user)} className="flex items-center gap-3 p-3 rounded-2xl hover:bg-black/[0.03] dark:hover:bg-white/5 transition-colors group">
                                    <Avatar src={user.avatar} alt={user.name} size="md" />
                                    <div className="flex-1 min-w-0">
                                        <p className="font-bold truncate group-hover:text-primary-700 dark:group-hover:text-primary-300">{user.name}</p>
                                        <p className="text-xs text-gray-500 truncate">@{user.username}</p>
                                    </div>
                                    <span className="text-xs text-gray-500 tabular-nums shrink-0">{user.followers} seguidores</span>
                                </Link>
                            ))}
                        </div>
                    </Reveal>
                </section>

                {/* Playlists populares */}
                <Reveal as="section">
                    <SectionTitle eyebrow="Repertórios" title="Playlists populares" to="/playlists/top" />
                    <div className="scroll-row md:grid md:grid-cols-5 md:overflow-visible md:mx-0 md:px-0">
                        {loading && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="aspect-square w-40 md:w-auto shrink-0" />)}
                        {!loading && topPlaylists.length === 0 && <p className="text-gray-500">Nenhuma playlist pública ainda.</p>}
                        {topPlaylists.map(p => (
                            <Link key={p.id} to={`/playlists/${p.id}`} className="group snap-start shrink-0 w-40 md:w-auto">
                                <div className="relative aspect-square rounded-3xl overflow-hidden group-hover:-translate-y-1 transition-transform duration-300">
                                    <Cover id={p.id} title={p.title} src={p.cover} className="w-full h-full text-4xl" />
                                    <span className="absolute bottom-3 right-3 h-11 w-11 rounded-full bg-white text-[#0f1412] flex items-center justify-center shadow-lg opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
                                        <Play className="h-4 w-4 ml-0.5" />
                                    </span>
                                </div>
                                <p className="mt-3 font-bold truncate group-hover:text-primary-700 dark:group-hover:text-primary-300">{p.title}</p>
                                <p className="text-xs text-gray-500 truncate">{p.author?.name} · {p.musicsCount ?? 0} músicas</p>
                            </Link>
                        ))}
                    </div>
                </Reveal>

                {/* Mais tocadas de todos os tempos (faixa rolável, estilo Spotify) */}
                {(loading || allTime.length > 0) && (
                    <Reveal as="section">
                        <SectionTitle eyebrow="Clássicos" title="Mais tocadas de todos os tempos" to="/cifras/top?periodo=todos" linkLabel="Ver todas" />
                        <ScrollRow>
                            {loading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-40 w-56 shrink-0" />)}
                            {allTime.map((m, i) => (
                                <Link key={m.id} to={`/cifras/${m.id}`} className={cn(CARD, 'group snap-start shrink-0 w-56 p-5 flex flex-col gap-4 hover:-translate-y-1 transition-transform duration-300')}>
                                    <div className="flex items-start justify-between">
                                        <span className={cn('text-5xl font-black leading-none tabular-nums', PODIUM[i] ?? 'text-gray-200 dark:text-gray-700')}>{i + 1}</span>
                                        <KeyChip value={m.originalKey} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-bold truncate group-hover:text-primary-700 dark:group-hover:text-primary-300">{m.title}</p>
                                        <p className="text-sm text-gray-500 truncate">{m.artist}</p>
                                    </div>
                                    <p className="text-xs text-gray-400 mt-auto tabular-nums">{m.views.toLocaleString('pt-BR')} visualizações</p>
                                </Link>
                            ))}
                        </ScrollRow>
                    </Reveal>
                )}

                {!currentUser && <Steps />}
                {!currentUser && <Bento />}
                {!currentUser && <Faq />}
                {!currentUser && <FinalCta />}
            </div>
        </Layout>
    );
};

/* ───────────────────────── Seções para visitantes ───────────────────────── */

/** Abertura: frase forte à esquerda, celular com uma cifra de verdade à direita. */
const Hero = () => (
    <section className="relative grid lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-8 items-center pt-6 md:pt-14">
        <div className="space-y-7">
            <Reveal>
                <h1 className="text-[2.9rem] leading-[0.95] sm:text-6xl lg:text-[5.25rem] font-black">
                    Seu repertório.<br />
                    <span className="text-primary-600 dark:text-primary-400">No tom certo.</span>
                </h1>
            </Reveal>
            <Reveal delay={160}>
                <p className="text-lg md:text-xl text-gray-600 dark:text-gray-300 max-w-[34rem] leading-relaxed">
                    Guarde suas cifras e arranjos, troque o tom com um toque e monte o seu repertório personalizado. Do celular ou do computador.
                </p>
            </Reveal>
            <Reveal delay={240} className="flex flex-wrap items-center gap-3">
                <Link to="/signup" className={INK_BTN}>Começar grátis <ArrowRight className="h-4 w-4" /></Link>
                <Link to="/cifras/top" className={GHOST_BTN}>Ver cifras em alta</Link>
            </Reveal>
        </div>

        <Reveal delay={200} className="relative flex justify-center lg:justify-end" >
            <PhoneMock />
        </Reveal>
    </section>
);

/** Exemplo fixo da página inicial (música em domínio público). */
const SAMPLE = {
    id: '', title: 'Noite Feliz', artist: 'Franz Gruber', originalKey: 'G', category: 'Natal',
    excerpt: '[Primeira parte]\nG\nNoite feliz, noite feliz\nD7        G\nÓ Senhor, Deus de amor\nC          G\nPobrezinho nasceu em Belém\nC          G\nEis na lapa Jesus, nosso bem',
};

/** Celular desenhado em CSS mostrando uma cifra com o seletor de tom funcionando. */
const PhoneMock = () => {
    const [shift, setShift] = useState(0);
    const s = SAMPLE;
    const key = transposeKey(s.originalKey, shift);

    return (
        <div className="relative float-soft">
            {/* Brilho atrás do celular */}
            <div className="absolute -inset-10 rounded-full bg-primary-400/25 blur-3xl dark:bg-primary-500/20" aria-hidden />

            <div className="relative w-[290px] sm:w-[310px] rounded-[2.75rem] bg-[#0f1412] p-2.5 shadow-[0_40px_80px_-30px_rgba(15,20,18,.55)] dark:bg-[#1d1d21] dark:ring-1 dark:ring-white/15">
                <div className="rounded-[2.25rem] bg-white dark:bg-[#151a18] overflow-hidden">
                    <div className="flex justify-center pt-2.5"><span className="h-5 w-24 rounded-full bg-[#0f1412]" /></div>
                    <div className="px-5 pt-4 pb-3 border-b border-black/[0.06] dark:border-white/10">
                        <p className="text-[11px] font-medium text-gray-400">Cifra · {s.category}</p>
                        <p className="text-xl font-black leading-tight truncate">{s.title}</p>
                        <p className="text-xs text-gray-500 truncate">{s.artist}</p>
                        <div className="mt-3 flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                                <button type="button" onClick={() => setShift(s => s - 1)} className="h-8 w-8 rounded-full bg-black/[0.05] dark:bg-white/10 flex items-center justify-center hover:bg-black/10" aria-label="Baixar meio tom"><Minus className="h-3.5 w-3.5" /></button>
                                <KeyChip value={key} />
                                <button type="button" onClick={() => setShift(s => s + 1)} className="h-8 w-8 rounded-full bg-black/[0.05] dark:bg-white/10 flex items-center justify-center hover:bg-black/10" aria-label="Subir meio tom"><Plus className="h-3.5 w-3.5" /></button>
                            </div>
                            {s.id ? (
                                <Link to={`/cifras/${s.id}`} className="text-[11px] font-semibold rounded-full bg-[#0f1412] text-white px-2.5 py-1 dark:bg-white dark:text-[#0f1412]">Abrir cifra</Link>
                            ) : (
                                <span className="text-[11px] font-semibold rounded-full bg-[#0f1412] text-white px-2.5 py-1 dark:bg-white dark:text-[#0f1412]">▶ Modo palco</span>
                            )}
                        </div>
                    </div>
                    <div className="px-5 py-4 h-[300px] overflow-hidden [mask-image:linear-gradient(180deg,#000_80%,transparent)]">
                        <CifraRenderer content={s.excerpt} transpose={shift} flats={flatsFor(s.originalKey, shift)} fontSize={12} />
                    </div>
                </div>
            </div>

            {/* Etiquetas flutuando ao redor */}
            <div className="hidden sm:flex absolute -left-16 top-24 items-center gap-2 rounded-2xl bg-white dark:bg-dark-surface border border-black/[0.06] dark:border-white/10 px-3.5 py-2.5 shadow-xl text-sm font-semibold">
                <span className="h-7 w-7 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-black">♪</span>
                Toque no − e no +
            </div>
            <div className="hidden sm:block absolute -right-10 bottom-16 rounded-2xl bg-white dark:bg-dark-surface border border-black/[0.06] dark:border-white/10 px-3.5 py-2.5 shadow-xl">
                <p className="text-[11px] text-gray-400 font-medium">A seguir no repertório</p>
                <p className="text-sm font-bold flex items-center gap-2">Então é Natal <KeyChip value="D" className="h-6" /></p>
            </div>
        </div>
    );
};

const Steps = () => {
    const steps = [
        { title: 'Publique a cifra', text: 'Cole de onde estiver ou escreva do zero, com tom original, afinação e categoria.' },
        { title: 'Monte o repertório', text: 'Coloque as músicas na sua preferência e defina o tom de cada uma.' },
        { title: 'Toque no modo palco', text: 'Tela cheia, letra grande, rolagem automática e a próxima música a um toque.' },
    ];
    return (
        <section>
            <Reveal className="max-w-2xl">
                <p className="text-sm font-medium text-primary-700 dark:text-primary-300">Como funciona</p>
                <h2 className="text-4xl md:text-6xl font-black mt-2 leading-[1]">Três passos.<br /><span className="text-gray-400">Do ensaio ao palco.</span></h2>
            </Reveal>
            <div className="grid md:grid-cols-3 gap-4 mt-10">
                {steps.map((s, i) => (
                    <Reveal key={s.title} delay={i * 100} className={cn(CARD, 'p-7')}>
                        <span className="text-sm font-bold text-primary-700 dark:text-primary-300 tabular-nums">0{i + 1}</span>
                        <h3 className="text-2xl font-black mt-6">{s.title}</h3>
                        <p className="text-gray-500 mt-2 leading-relaxed">{s.text}</p>
                    </Reveal>
                ))}
            </div>
        </section>
    );
};

/** Grade de recursos com tamanhos variados (bento). */
const Bento = () => {
    // Padrão: Dó maior (C). Os botões sobem/descem meio tom.
    const [shift, setShift] = useState(0);
    const chords = ['C', 'Am', 'F', 'G7'];
    return (
        <section>
            <Reveal className="max-w-3xl">
                <p className="text-sm font-medium text-primary-700 dark:text-primary-300">Recursos</p>
                <h2 className="text-4xl md:text-6xl font-black mt-2 leading-[1]">Tudo que o músico precisa.<br /><span className="text-gray-400">Nada que atrapalha.</span></h2>
            </Reveal>

            <div className="grid md:grid-cols-6 gap-4 mt-10">
                {/* Transposição (card grande, interativo) */}
                <Reveal className="md:col-span-4 rounded-3xl bg-[#0f1412] text-white p-7 md:p-9 overflow-hidden relative dark:bg-gradient-to-br dark:from-[#12302c] dark:to-dark-surface dark:ring-1 dark:ring-white/10">
                    <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-primary-500/30 blur-3xl" aria-hidden />
                    <h3 className="relative text-3xl md:text-4xl font-black">Qualquer tom.<br />Um toque.</h3>
                    <p className="relative text-white/60 mt-3 max-w-md">A cantora pediu um tom abaixo? Todos os acordes da cifra mudam na hora.</p>
                    <div className="relative mt-8 flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1 rounded-full bg-white/10 p-1">
                            <button type="button" onClick={() => setShift(s => s - 1)} className="h-9 w-9 rounded-full hover:bg-white/15 flex items-center justify-center" aria-label="Baixar meio tom"><Minus className="h-4 w-4" /></button>
                            <span className="px-3 font-mono font-bold">Tom: {transposeKey('C', shift)}</span>
                            <button type="button" onClick={() => setShift(s => s + 1)} className="h-9 w-9 rounded-full hover:bg-white/15 flex items-center justify-center" aria-label="Subir meio tom"><Plus className="h-4 w-4" /></button>
                        </div>
                        <div className="flex gap-2">
                            {chords.map(c => (
                                <span key={c} className="font-mono font-bold text-lg rounded-xl bg-white/10 px-3 py-1.5 text-primary-300">{transposeChord(c, shift, flatsFor('C', shift))}</span>
                            ))}
                        </div>
                    </div>
                </Reveal>

                <Feature className="md:col-span-2" delay={100} icon={<Play className="h-5 w-5" />} title="Modo palco" text="Tela cheia, letra grande e rolagem automática para tocar sem tirar a mão do instrumento." />
                <Feature className="md:col-span-2" delay={0} icon={<Share2 className="h-5 w-5" />} title="Repertório para a banda" text="Mande um link e todo mundo vê a mesma ordem e os mesmos tons." />
                <Feature className="md:col-span-2" delay={100} icon={<Lock className="h-5 w-5" />} title="Privado ou público" text="Seus arranjos só aparecem para outras pessoas se você quiser." />
                <Feature className="md:col-span-2" delay={200} icon={<MonitorSmartphone className="h-5 w-5" />} title="Em qualquer lugar" text="No celular no palco, no computador no ensaio. Sempre sincronizado." />
            </div>
        </section>
    );
};

const Feature = ({ icon, title, text, className, delay }: { icon: ReactNode; title: string; text: string; className?: string; delay?: number }) => (
    <Reveal delay={delay} className={cn(CARD, 'p-7 flex flex-col', className)}>
        <span className="h-11 w-11 rounded-2xl bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300 flex items-center justify-center">{icon}</span>
        <h3 className="text-xl font-black mt-6">{title}</h3>
        <p className="text-gray-500 mt-2 leading-relaxed">{text}</p>
    </Reveal>
);

const FAQ = [
    { q: 'É grátis mesmo?', a: 'Sim. Criar cifras, montar repertórios e usar o modo palco não custa nada e não pede cartão.' },
    { q: 'Posso trocar o tom das músicas?', a: 'Sim, em qualquer cifra. Dentro de um repertório você salva o tom de cada música, para tocar sempre no tom certo.' },
    { q: 'Minhas cifras ficam públicas?', a: 'Só se você quiser. Cada cifra e cada repertório pode ser público ou privado; os privados só você vê.' },
    { q: 'Dá para usar com a banda inteira?', a: 'Sim. Deixe o repertório público e mande o link: todos veem a mesma ordem e os mesmos tons.' },
    { q: 'Funciona no celular?', a: 'Sim. O site funciona no navegador do celular, do tablet e do computador, sem instalar nada.' },
];

const Faq = () => {
    const [open, setOpen] = useState<number | null>(0);
    return (
        <section className="grid lg:grid-cols-[0.8fr_1.2fr] gap-10">
            <Reveal>
                <p className="text-sm font-medium text-primary-700 dark:text-primary-300">Dúvidas</p>
                <h2 className="text-4xl md:text-5xl font-black mt-2 leading-[1]">Perguntas<br />frequentes</h2>
                
            </Reveal>
            <Reveal delay={100} className="space-y-3">
                {FAQ.map((f, i) => (
                    <div key={f.q} className={cn(CARD, 'overflow-hidden')}>
                        <button className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left font-bold text-lg" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                            {f.q}
                            <ChevronDown className={cn('h-5 w-5 text-gray-400 shrink-0 transition-transform', open === i && 'rotate-180')} />
                        </button>
                        {open === i && <p className="px-6 pb-5 -mt-1 text-gray-600 dark:text-gray-400 leading-relaxed animate-fade-in">{f.a}</p>}
                    </div>
                ))}
            </Reveal>
        </section>
    );
};

const FinalCta = () => (
    <Reveal as="section" className="relative overflow-hidden rounded-[2.5rem] bg-[#0f1412] text-white px-6 py-16 md:px-16 md:py-24 text-center dark:bg-dark-surface dark:ring-1 dark:ring-white/10">
        <div className="absolute left-1/2 -translate-x-1/2 -bottom-40 h-80 w-[40rem] rounded-full bg-primary-500/35 blur-3xl" aria-hidden />
        <h2 className="relative text-4xl md:text-6xl font-black leading-[1]">O próximo ensaio<br /><span className="text-primary-300">começa aqui.</span></h2>
        <p className="relative text-white/60 mt-5 max-w-lg mx-auto text-lg">Crie sua conta, publique a primeira cifra e monte o repertório do Natal hoje mesmo.</p>
        <div className="relative mt-9 flex flex-wrap justify-center gap-3">
            <Link to="/signup" className="inline-flex items-center gap-2 h-12 px-7 rounded-full bg-white text-[#0f1412] font-semibold hover:bg-primary-50 active:scale-[0.98] transition">
                Começar grátis <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link to="/cifras/top" className="inline-flex items-center gap-2 h-12 px-7 rounded-full border border-white/20 font-semibold hover:bg-white/10 transition">
                Explorar cifras
            </Link>
        </div>
    </Reveal>
);
