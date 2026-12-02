import { useEffect } from 'react';

export const SITE_NAME = 'Arranjo Fácil';

export const pageTitle = (title?: string | null) => (title ? `${title} · ${SITE_NAME}` : SITE_NAME);

/** Título da aba do navegador. Sem título (ainda carregando) fica o nome do site. */
export function usePageTitle(title?: string | null) {
    useEffect(() => {
        document.title = pageTitle(title);
    }, [title]);
}

/** Títulos fixos por rota. As páginas de uma cifra, playlist ou perfil trocam pelo nome delas. */
const ROUTE_TITLES: [RegExp, string][] = [
    [/^\/$/, ''],
    [/^\/search/, 'Busca'],
    [/^\/politicas/, 'Políticas'],
    [/^\/login/, 'Entrar'],
    [/^\/signup/, 'Criar conta'],
    [/^\/forgot-password/, 'Esqueci a senha'],
    [/^\/reset-password/, 'Nova senha'],
    [/^\/(confirm-email|confirm-new-email|registration-success)/, 'Confirmação de e-mail'],
    [/^\/cifras\/new$/, 'Nova cifra'],
    [/^\/cifras\/[^/]+\/edit$/, 'Editar cifra'],
    [/^\/cifras\/top$/, 'Top cifras'],
    [/^\/cifras$/, 'Cifras'],
    [/^\/playlists\/top$/, 'Top playlists'],
    [/^\/playlists$/, 'Playlists'],
    [/^\/settings/, 'Configurações'],
    [/^\/admin/, 'Admin'],
];

export const routeTitle = (pathname: string) => ROUTE_TITLES.find(([re]) => re.test(pathname))?.[1];
