import type { ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { cn } from '../lib/utils';

const UPDATED_AT = '26/11/2026';
const CONTACT = 'pelo formulário de denúncia do site ou respondendo qualquer email do Arranjo Fácil';

const TABS = [
    { id: 'diretrizes', label: 'Diretrizes da Comunidade' },
    { id: 'termos', label: 'Termos de Uso' },
    { id: 'privacidade', label: 'Privacidade' },
] as const;

const H = ({ children }: { children: ReactNode }) => <h2 className="text-xl font-bold mt-8 mb-3 text-gray-900 dark:text-white">{children}</h2>;
const P = ({ children }: { children: ReactNode }) => <p className="mb-3 leading-relaxed">{children}</p>;
const UL = ({ children }: { children: ReactNode }) => <ul className="list-disc pl-6 space-y-1.5 mb-4">{children}</ul>;

const Diretrizes = () => (
    <>
        <P>O Arranjo Fácil é um espaço para músicos guardarem, compartilharem e tocarem cifras e arranjos. Estas regras existem para manter o site útil e acolhedor para todos.</P>

        <H>O que é permitido</H>
        <UL>
            <li>Cifras, tablaturas, arranjos e letras com acordes, de sua autoria ou transcritos por você.</li>
            <li>Playlists e repertórios com cifras públicas.</li>
            <li>Correções, versões alternativas e arranjos diferentes de uma mesma música.</li>
        </UL>

        <H>O que não é permitido</H>
        <UL>
            <li><b>Spam:</b> divulgação, links suspeitos, conteúdo repetido em massa ou criado por robôs.</li>
            <li><b>Conteúdo que não é cifra:</b> textos aleatórios, "trollagem", cifras propositalmente erradas ou enganosas.</li>
            <li><b>Discurso de ódio e discriminação</b> por raça, etnia, religião, gênero, orientação sexual, deficiência ou origem.</li>
            <li><b>Assédio:</b> ataques pessoais, ameaças, exposição de dados de terceiros.</li>
            <li><b>Conteúdo sexual explícito</b> ou violência gráfica.</li>
            <li><b>Contas falsas:</b> se passar por outra pessoa, artista ou empresa; criar várias contas para burlar punições.</li>
            <li><b>Violação de direitos autorais</b> quando o titular solicitar a remoção.</li>
            <li><b>Abuso do sistema:</b> denúncias falsas em massa, tentativas de burlar limites ou atacar o site.</li>
        </UL>

        <H>Como aplicamos as regras</H>
        <P>As medidas são proporcionais à gravidade e à reincidência. Casos graves (spam automatizado, ódio, ameaças) podem ir direto para o banimento.</P>
        <ol className="list-decimal pl-6 space-y-1.5 mb-4">
            <li><b>Advertência</b> por email, com o motivo.</li>
            <li><b>Conteúdo oculto ou removido:</b> a publicação deixa de aparecer para o público.</li>
            <li><b>Suspensão temporária</b> da conta (1, 7 ou 30 dias).</li>
            <li><b>Banimento permanente</b> da conta e ocultação de todo o seu conteúdo.</li>
        </ol>
        <P>Conteúdo denunciado por várias pessoas diferentes pode ser ocultado automaticamente até ser revisado por um administrador.</P>

        <H>Denúncias e contestação</H>
        <P>Use o botão <b>Denunciar</b> em cifras, playlists e perfis. Se você acha que uma medida contra sua conta foi um engano, entre em contato {CONTACT}.</P>
    </>
);

const Termos = () => (
    <>
        <H>1. Aceitação</H>
        <P>Ao criar uma conta ou usar o Arranjo Fácil, você concorda com estes Termos, com a <Link to="/politicas/privacidade" className="text-primary-600 underline">Política de Privacidade</Link> e com as <Link to="/politicas/diretrizes" className="text-primary-600 underline">Diretrizes da Comunidade</Link>.</P>

        <H>2. Sua conta</H>
        <UL>
            <li>Você é responsável pela segurança da sua senha e por tudo que acontece na sua conta.</li>
            <li>As informações de cadastro devem ser verdadeiras. Emails temporários não são aceitos.</li>
            <li>Uma pessoa não deve manter várias contas para burlar limites ou punições.</li>
        </UL>

        <H>3. Seu conteúdo</H>
        <UL>
            <li>Você continua dono do que publica. Ao publicar como <b>público</b>, você autoriza o Arranjo Fácil a exibir esse conteúdo no site.</li>
            <li>Você declara ter o direito de publicar o conteúdo. Letras e composições pertencem aos seus autores; atenderemos pedidos de remoção de titulares.</li>
            <li>Conteúdo <b>privado</b> só é visível para você (e para administradores em caso de moderação ou suporte).</li>
        </UL>

        <H>4. Moderação</H>
        <P>Podemos ocultar ou remover conteúdo e suspender ou banir contas que violem as Diretrizes, conforme descrito nelas. Existem limites de uso (ex.: quantidade de publicações por dia) para evitar spam.</P>

        <H>5. Disponibilidade</H>
        <P>O serviço é oferecido "como está". Faça cópias das suas cifras importantes; não garantimos disponibilidade ininterrupta.</P>

        <H>6. Encerramento</H>
        <P>Você pode apagar sua conta a qualquer momento em Configurações. Isso remove suas cifras e playlists.</P>

        <H>7. Alterações</H>
        <P>Estes termos podem ser atualizados. Mudanças relevantes serão comunicadas no site.</P>
    </>
);

const Privacidade = () => (
    <>
        <P>Esta política explica quais dados coletamos e por quê, em linha com a Lei Geral de Proteção de Dados (LGPD).</P>

        <H>Dados que coletamos</H>
        <UL>
            <li><b>Cadastro:</b> nome, username, email e senha (armazenada de forma criptografada). No login com Google, recebemos nome, email e foto.</li>
            <li><b>Conteúdo:</b> cifras, playlists, favoritos e quem você segue.</li>
            <li><b>Uso:</b> data do último acesso e visualizações de cifras. Para visitantes sem conta, usamos um identificador anônimo (hash) derivado de IP e navegador, apenas para não contar visualizações repetidas.</li>
            <li><b>Moderação:</b> denúncias que você envia ou recebe e medidas aplicadas à conta.</li>
        </UL>

        <H>Para que usamos</H>
        <UL>
            <li>Fazer o site funcionar (login, suas cifras e playlists).</li>
            <li>Enviar emails de confirmação, recuperação de senha e avisos de moderação.</li>
            <li>Prevenir spam, fraude e abuso.</li>
            <li>Gerar estatísticas agregadas para melhorar o produto.</li>
        </UL>

        <H>O que é público</H>
        <P>Seu nome, username, foto, bio e o conteúdo marcado como público. <b>Seu email nunca é exibido</b> para outros usuários.</P>

        <H>Compartilhamento</H>
        <P>Não vendemos seus dados. Usamos fornecedores para operar o serviço (hospedagem, banco de dados, envio de email e login com Google), apenas no necessário.</P>

        <H>Seus direitos</H>
        <P>Você pode acessar e corrigir seus dados em Configurações e apagar sua conta a qualquer momento. Para outros pedidos (cópia dos dados, dúvidas), entre em contato {CONTACT}.</P>
    </>
);

export const Policies = () => {
    const { tab } = useParams<{ tab: string }>();
    if (!TABS.some(t => t.id === tab)) return <Navigate to="/politicas/diretrizes" replace />;

    return (
        <Layout>
            <div className="max-w-3xl mx-auto">
                <h1 className="text-3xl font-bold mb-2">Políticas</h1>
                <p className="text-sm text-gray-500 mb-6">Última atualização: {UPDATED_AT}</p>

                <nav className="flex gap-1 border-b border-gray-200 dark:border-dark-border mb-6 overflow-x-auto">
                    {TABS.map(t => (
                        <Link
                            key={t.id}
                            to={`/politicas/${t.id}`}
                            className={cn(
                                'px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px',
                                tab === t.id ? 'border-primary-600 text-primary-700 dark:text-primary-300' : 'border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
                            )}
                        >
                            {t.label}
                        </Link>
                    ))}
                </nav>

                <article className="text-gray-700 dark:text-gray-300">
                    {tab === 'diretrizes' && <Diretrizes />}
                    {tab === 'termos' && <Termos />}
                    {tab === 'privacidade' && <Privacidade />}
                </article>
            </div>
        </Layout>
    );
};
