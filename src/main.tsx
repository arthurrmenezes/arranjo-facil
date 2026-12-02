import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

import { GoogleOAuthProvider } from '@react-oauth/google';
import { GOOGLE_CLIENT_ID } from './lib/config';
import { initPwa } from './lib/pwa';

// App instalável: escuta o aviso do navegador antes de tudo, para não perdê-lo
initPwa();

const root = createRoot(document.getElementById('root')!);

// "Entrar com Google" só é carregado quando o Client ID estiver configurado (VITE_GOOGLE_CLIENT_ID)
root.render(
  GOOGLE_CLIENT_ID
    ? <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}><App /></GoogleOAuthProvider>
    : <App />,
)

// Service worker: app instalável, abre e toca cifras sem internet (só em produção)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* sem offline, o site segue normal */ }); });
}
