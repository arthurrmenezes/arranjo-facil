import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

import { GoogleOAuthProvider } from '@react-oauth/google';
import { GOOGLE_CLIENT_ID } from './lib/config';

const root = createRoot(document.getElementById('root')!);

// "Entrar com Google" só é carregado quando o Client ID estiver configurado (VITE_GOOGLE_CLIENT_ID)
root.render(
  GOOGLE_CLIENT_ID
    ? <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}><App /></GoogleOAuthProvider>
    : <App />,
)
