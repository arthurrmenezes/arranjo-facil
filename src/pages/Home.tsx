import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, TrendingUp, ChevronDown, ChevronUp, Music, ListMusic, User as UserIcon, Play } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';

export const Home = () => {
    const { fetchCifras, fetchPlaylists, fetchUsers, cifras, playlists, topUsers, currentUser } = useStore();

    useEffect(() => {
        fetchCifras({ limit: 5, sort: 'popular' });
        fetchPlaylists({ limit: 5, sort: 'popular' });
        fetchUsers({ limit: 5, sort: 'followers' });
    }, [fetchCifras, fetchPlaylists, fetchUsers]);

    const topCifras = cifras?.slice(0, 5) || [];
    const topPlaylists = playlists?.slice(0, 5) || [];
    const topProfiles = topUsers?.slice(0, 5) || [];

    return (
        <Layout>
            <div className="space-y-24 pb-20">

                {/* Hero Section Removed */}

                {/* Mais Acessadas Section */}
                <section className="container mx-auto px-4">
                    <div className="flex items-center gap-3 mb-12">
                        <div className="p-3 bg-primary-100 dark:bg-primary-900/30 rounded-xl text-primary-600 dark:text-primary-400">
                            <TrendingUp className="h-8 w-8" />
                        </div>
                        <div>
                            <h2 className="text-3xl font-bold text-gray-900 dark:text-white">Em Alta</h2>
                            <p className="text-gray-500 dark:text-gray-400">Veja as categorias mais acessadas.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* Cifras Column */}
                        <div className="space-y-6">
                            <div className="flex items-center justify-between border-b border-gray-100 dark:border-dark-border pb-4">
                                <div className="flex items-center gap-2 text-primary-600 dark:text-primary-400">
                                    <Music className="h-5 w-5" />
                                    <h3 className="font-bold tracking-wide text-sm uppercase">Top Cifras</h3>
                                </div>
                                <Link to="/cifras/top" className="text-sm font-medium text-gray-500 hover:text-primary-600 transition-colors flex items-center gap-1">
                                    Ver todas <ArrowRight className="h-3 w-3" />
                                </Link>
                            </div>
                            <div className="space-y-4">
                                {topCifras.map((cifra, index) => (
                                    <Link key={cifra.id} to={`/cifras/${cifra.id}`} className="block group">
                                        <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 flex items-center gap-4 transition-all duration-200 hover:shadow-md hover:border-primary-200 dark:hover:border-primary-800 hover:-translate-y-0.5 h-24">
                                            <span className={`text-2xl font-bold w-8 text-center ${index < 3 ? 'text-primary-500' : 'text-gray-300 dark:text-gray-600'}`}>
                                                {index + 1}
                                            </span>
                                            <div className="flex-1 min-w-0 flex flex-col justify-center">
                                                <h4 className="font-bold text-gray-900 dark:text-white truncate group-hover:text-primary-600 transition-colors">{cifra.title} - {cifra.artist}</h4>
                                                <p className="text-sm text-gray-500 dark:text-gray-400 truncate">por {cifra.author?.name || 'Desconhecido'}</p>
                                            </div>
                                            <Badge variant="secondary" className="text-xs font-mono shrink-0">
                                                Tom: {cifra.originalKey}
                                            </Badge>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </div>

                        {/* Playlists Column */}
                        <div className="space-y-6">
                            <div className="flex items-center justify-between border-b border-gray-100 dark:border-dark-border pb-4">
                                <div className="flex items-center gap-2 text-secondary-600 dark:text-secondary-400">
                                    <ListMusic className="h-5 w-5" />
                                    <h3 className="font-bold tracking-wide text-sm uppercase">Top Playlists</h3>
                                </div>
                                <Link to="/playlists/top" className="text-sm font-medium text-gray-500 hover:text-secondary-600 transition-colors flex items-center gap-1">
                                    Ver todas <ArrowRight className="h-3 w-3" />
                                </Link>
                            </div>
                            <div className="space-y-4">
                                {topPlaylists.map((playlist, index) => (
                                    <Link key={playlist.id} to={`/playlists/${playlist.id}`} className="block group">
                                        <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 flex items-center gap-4 transition-all duration-200 hover:shadow-md hover:border-secondary-200 dark:hover:border-secondary-800 hover:-translate-y-0.5 h-24">
                                            <span className={`text-2xl font-bold w-8 text-center ${index < 3 ? 'text-secondary-500' : 'text-gray-300 dark:text-gray-600'}`}>
                                                {index + 1}
                                            </span>
                                            <div className="flex-1 min-w-0 flex flex-col justify-center">
                                                <h4 className="font-bold text-gray-900 dark:text-white truncate group-hover:text-secondary-600 transition-colors">{playlist.title}</h4>
                                                <div className="flex items-center gap-2 text-xs text-gray-500">
                                                    <span className="truncate">por {playlist.author?.name}</span>
                                                    <span className="shrink-0">•</span>
                                                    <span className="shrink-0">{playlist.musicsCount ?? playlist.musics?.length ?? 0} músicas</span>
                                                </div>
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </div>

                        {/* Perfis Column */}
                        <div className="space-y-6">
                            <div className="flex items-center justify-between border-b border-gray-100 dark:border-dark-border pb-4">
                                <div className="flex items-center gap-2 text-accent-600 dark:text-accent-400">
                                    <UserIcon className="h-5 w-5" />
                                    <h3 className="font-bold tracking-wide text-sm uppercase">Top Perfis</h3>
                                </div>
                                <div className="text-sm text-gray-400">Mais seguidos</div>
                            </div>
                            <div className="space-y-4">
                                {topProfiles.map((user, index) => (
                                    <Link key={user.id} to={`/users/${user.id}`} className="block group">
                                        <div className="bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-xl p-4 flex items-center gap-4 transition-all duration-200 hover:shadow-md hover:border-accent-200 dark:hover:border-accent-800 hover:-translate-y-0.5 h-24">
                                            <span className={`text-2xl font-bold w-8 text-center ${index < 3 ? 'text-accent-500' : 'text-gray-300 dark:text-gray-600'}`}>
                                                {index + 1}
                                            </span>
                                            <Avatar src={user.avatar} alt={user.name} size="md" className="ring-2 ring-offset-2 ring-transparent group-hover:ring-accent-500 transition-all shrink-0" />
                                            <div className="flex-1 min-w-0 flex flex-col justify-center">
                                                <h4 className="font-bold text-gray-900 dark:text-white truncate group-hover:text-accent-600 transition-colors">{user.name}</h4>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">@{user.username || user.email.split('@')[0]}</p>
                                            </div>
                                            <div className="text-xs font-medium bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded-full text-gray-600 dark:text-gray-300 shrink-0">
                                                {user.followers} seguidores
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>

                {/* Como funciona Section */}
                <section className="py-0 bg-gray-50 dark:bg-white/5">
                    <div className="container mx-auto px-4">
                        <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
                            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white">Como funciona</h2>
                            <p className="text-lg text-gray-600 dark:text-gray-300">
                                Ferramentas profissionais simplificadas para o seu dia a dia musical.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                            <FeatureCard
                                icon={<Music className="h-8 w-8 text-white" />}
                                color="bg-primary-500"
                                title="Publique Cifras"
                                description="Salve suas cifras e arranjos."
                            />
                            <FeatureCard
                                icon={<ListMusic className="h-8 w-8 text-white" />}
                                color="bg-secondary-500"
                                title="Crie Repertórios"
                                description="Organize suas músicas em playlists personalizadas, toque em sequência sem interrupção."
                            />
                            <FeatureCard
                                icon={<Play className="h-8 w-8 text-white" />}
                                color="bg-accent-500"
                                title="Modo Performance"
                                description="Toque sem distrações. Rolagem automática e controles simplificados."
                            />
                        </div>
                    </div>
                </section>

                {/* Nossa Missão Section */}
                <section className="container mx-auto px-4 py-12">
                    <div className="bg-gradient-to-br from-primary-900 to-secondary-900 rounded-3xl p-8 md:p-16 text-center text-white relative overflow-hidden shadow-2xl">
                        <div className="absolute top-0 left-0 w-full h-full bg-[url('https://images.unsplash.com/photo-1511379938547-c1f69419868d?ixlib=rb-4.0.3&auto=format&fit=crop&w=2070&q=80')] opacity-10 bg-cover bg-center mix-blend-overlay"></div>
                        <div className="relative z-10 max-w-3xl mx-auto space-y-8">
                            <h2 className="text-3xl md:text-4xl font-bold">Nossa Missão</h2>
                            <p className="text-lg md:text-xl text-gray-100 leading-relaxed font-light">
                                "Nossa missão é simplificar a jornada musical de artistas e adoradores, oferecendo uma plataforma intuitiva para organizar, acessar e compartilhar cifras. Acreditamos que a tecnologia deve ser uma aliada invisível, garantindo que você tenha todo o seu repertório na ponta dos dedos para focar no que realmente importa: tocar e emocionar."
                            </p>
                            <Link to={currentUser ? "/profile" : "/signup"} className="inline-block">
                                <Button size="lg" className="bg-white text-primary-900 hover:bg-gray-100 border-none font-bold px-8 rounded-full">
                                    Faça parte da comunidade
                                </Button>
                            </Link>
                        </div>
                    </div>
                </section>

                {/* Perguntas Frequentes Section */}
                <section className="container mx-auto px-4 max-w-3xl">
                    <div className="text-center mb-12 space-y-4">
                        <h2 className="text-3xl font-bold text-gray-900 dark:text-white">Perguntas Frequentes</h2>
                        <p className="text-gray-600 dark:text-gray-400">Ficou com dúvida? Dá uma olhada aqui</p>
                    </div>

                    <div className="space-y-4">
                        <AccordionItem
                            title="Como funciona o Arranjo Fácil?"
                            content="O Arranjo Fácil é uma plataforma completa para gestão musical. Você cria sua conta, cadastra suas músicas, organiza em playlists e usa nossas ferramentas de performance para tocar ao vivo."
                        />
                        <AccordionItem
                            title="É gratuito para usar?"
                            content="Sim! Oferecemos um plano gratuito robusto que permite criar cifras, playlists e acessar o modo performance. Recursos avançados podem ser parte de planos futuros."
                        />
                        <AccordionItem
                            title="Posso compartilhar minhas playlists?"
                            content="Com certeza! Você pode definir a visibilidade das suas playlists como 'Pública' e compartilhar o link com quem quiser."
                        />
                        <AccordionItem
                            title="Funciona offline?"
                            content="O Arranjo Fácil é uma aplicação web. Atualmente requer conexão, mas estamos desenvolvendo recursos de cache para garantir acesso às suas cifras mesmo sem internet."
                        />
                    </div>
                </section>
            </div>
        </Layout>
    );
};

const FeatureCard = ({ icon, color, title, description }: { icon: React.ReactNode, color: string, title: string, description: string }) => (
    <Card className="border-none shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
        <CardContent className="p-8 text-center space-y-6">
            <div className={`w-16 h-16 ${color} rounded-2xl flex items-center justify-center mx-auto shadow-lg transition-transform group-hover:scale-110`}>
                {icon}
            </div>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white">{title}</h3>
            <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
                {description}
            </p>
        </CardContent>
    </Card>
);

const AccordionItem = ({ title, content }: { title: string, content: string }) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className="bg-white dark:bg-dark-surface border border-gray-200 dark:border-dark-border rounded-xl overflow-hidden transition-all duration-200">
            <button
                className="w-full px-6 py-4 flex items-center justify-between text-left focus:outline-none hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                onClick={() => setIsOpen(!isOpen)}
            >
                <span className="font-semibold text-gray-900 dark:text-white">{title}</span>
                {isOpen ? <ChevronUp className="h-5 w-5 text-gray-400" /> : <ChevronDown className="h-5 w-5 text-gray-400" />}
            </button>
            <div
                className={`px-6 text-gray-600 dark:text-gray-400 transition-all duration-200 ease-in-out overflow-hidden ${isOpen ? 'max-h-48 py-4 border-t border-gray-100 dark:border-dark-border' : 'max-h-0'
                    }`}
            >
                {content}
            </div>
        </div>
    );
};
