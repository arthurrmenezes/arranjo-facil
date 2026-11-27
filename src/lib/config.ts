/** Client ID do "Entrar com Google". Vazio = botão do Google escondido. */
export const GOOGLE_CLIENT_ID: string = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
export const GOOGLE_ENABLED = GOOGLE_CLIENT_ID.length > 0;
