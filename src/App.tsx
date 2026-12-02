import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams, useLocation } from 'react-router-dom';
import { pageTitle, routeTitle } from './lib/usePageTitle';
import { Home } from './pages/Home';
import { Login, Signup } from './pages/Auth';
import { useStore } from './store/useStore';
import { ToastProvider } from './components/ui/Toast';
import { PrivateRoute } from './components/auth/PrivateRoute';
import { AdminRoute } from './components/auth/AdminRoute';
import { ErrorBoundary } from './components/ErrorBoundary';

/**
 * Carregamento sob demanda: cada página vira um arquivo JS separado, baixado só quando
 * é aberta. A home e o login ficam no pacote principal para abrirem instantaneamente.
 */
function page<T extends Record<string, unknown>>(loader: () => Promise<T>, name: keyof T) {
  return lazy(() => loader().then(m => ({ default: m[name] as ComponentType })).catch(reloadOnStaleBuild));
}

/**
 * Saiu uma versão nova do site enquanto esta aba (ou o app instalado) estava aberta: os arquivos
 * antigos já não existem no servidor. Recarrega uma vez para pegar a versão nova, em vez de dar erro.
 */
function reloadOnStaleBuild(error: unknown): never {
  const KEY = 'af:chunk-reload';
  const last = Number(sessionStorage.getItem(KEY) || 0);
  if (navigator.onLine && Date.now() - last > 30_000) {
    sessionStorage.setItem(KEY, String(Date.now()));
    window.location.reload();
  }
  throw error;
}

const ForgotPassword = page(() => import('./pages/ForgotPassword'), 'ForgotPassword');
const ResetPassword = page(() => import('./pages/ResetPassword'), 'ResetPassword');
const EmailConfirmation = page(() => import('./pages/EmailConfirmation'), 'EmailConfirmation');
const ConfirmNewEmail = page(() => import('./pages/ConfirmNewEmail'), 'ConfirmNewEmail');
const RegistrationSuccess = page(() => import('./pages/RegistrationSuccess'), 'RegistrationSuccess');
const Profile = page(() => import('./pages/Profile'), 'Profile');
const Settings = page(() => import('./pages/Settings'), 'Settings');
const CifraIndex = page(() => import('./pages/CifraIndex'), 'CifraIndex');
const CifraView = page(() => import('./pages/CifraView'), 'CifraView');
const CifraEditor = page(() => import('./pages/CifraEditor'), 'CifraEditor');
const TopCifras = page(() => import('./pages/TopCifras'), 'TopCifras');
const PlaylistIndex = page(() => import('./pages/PlaylistIndex'), 'PlaylistIndex');
const TopPlaylists = page(() => import('./pages/TopPlaylists'), 'TopPlaylists');
const PlaylistDetail = page(() => import('./pages/PlaylistDetail'), 'PlaylistDetail');
const PlaylistPrint = page(() => import('./pages/PlaylistPrint'), 'PlaylistPrint');
const UserCifras = page(() => import('./pages/UserCifras'), 'UserCifras');
const UserPlaylists = page(() => import('./pages/UserPlaylists'), 'UserPlaylists');
const UserConnections = page(() => import('./pages/UserConnections'), 'default');
const SearchResults = page(() => import('./pages/SearchResults'), 'SearchResults');
const PerformanceMode = page(() => import('./pages/PerformanceMode'), 'PerformanceMode');
const PlaylistPerformanceMode = page(() => import('./pages/PlaylistPerformanceMode'), 'PlaylistPerformanceMode');
const Policies = page(() => import('./pages/Policies'), 'Policies');
const AdminLayout = page(() => import('./pages/admin/AdminLayout'), 'AdminLayout');
const AdminDashboard = page(() => import('./pages/admin/AdminDashboard'), 'AdminDashboard');
const AdminUsers = page(() => import('./pages/admin/AdminUsers'), 'AdminUsers');
const AdminMusics = page(() => import('./pages/admin/AdminMusics'), 'AdminMusics');
const AdminMusicEditor = page(() => import('./pages/admin/AdminMusicEditor'), 'AdminMusicEditor');
const AdminPlaylists = page(() => import('./pages/admin/AdminPlaylists'), 'AdminPlaylists');
const AdminReports = page(() => import('./pages/admin/AdminReports'), 'AdminReports');
const AdminLogs = page(() => import('./pages/admin/AdminLogs'), 'AdminLogs');

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-dark-bg">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
  </div>
);

/**
 * Título da aba conforme a página ("Playlists · Arranjo Fácil"). Fica antes das rotas: as páginas de
 * uma cifra, playlist ou perfil rodam depois e trocam pelo nome delas (usePageTitle).
 */
const RouteTitle = () => {
  const { pathname } = useLocation();
  useEffect(() => { document.title = pageTitle(routeTitle(pathname)); }, [pathname]);
  return null;
};

/** /username → perfil público (estilo Instagram). /@username redireciona para /username. */
const HandleRoute = () => {
  const { handle } = useParams();
  if (!handle) return <Navigate to="/" replace />;
  if (handle.startsWith('@')) return <Navigate to={`/${handle.slice(1)}`} replace />;
  return <Profile />;
};

function App() {
  const { isAuthenticated, checkAuth } = useStore();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <Router>
      <RouteTitle />
      <ToastProvider>
        <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<SearchResults />} />
            <Route path="/politicas" element={<Navigate to="/politicas/diretrizes" replace />} />
            <Route path="/politicas/:tab" element={<Policies />} />

            {/* Auth */}
            <Route path="/login" element={!isAuthenticated ? <Login /> : <Navigate to="/" />} />
            <Route path="/signup" element={!isAuthenticated ? <Signup /> : <Navigate to="/" />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/confirm-email" element={<EmailConfirmation />} />
            <Route path="/confirm-new-email" element={<ConfirmNewEmail />} />
            <Route path="/registration-success" element={<RegistrationSuccess />} />

            {/* Protected Routes */}
            <Route element={<PrivateRoute />}>
              <Route path="/cifras" element={<CifraIndex />} />
              <Route path="/cifras/new" element={<CifraEditor />} />
              <Route path="/cifras/:id/edit" element={<CifraEditor />} />
              <Route path="/playlists" element={<PlaylistIndex />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/users/:id/following" element={<UserConnections />} />
              <Route path="/users/:id/followers" element={<UserConnections />} />
              <Route path="/settings" element={<Settings />} />
            </Route>

            {/* Admin */}
            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="musics" element={<AdminMusics />} />
                <Route path="musics/new" element={<AdminMusicEditor />} />
                <Route path="musics/:id" element={<AdminMusicEditor />} />
                <Route path="playlists" element={<AdminPlaylists />} />
                <Route path="reports" element={<AdminReports />} />
                <Route path="logs" element={<AdminLogs />} />
              </Route>
            </Route>

            {/* Public Routes */}
            <Route path="/cifras/top" element={<TopCifras />} />
            <Route path="/playlists/top" element={<TopPlaylists />} />
            <Route path="/playlists/:id" element={<PlaylistDetail />} />
            <Route path="/playlists/:id/print" element={<PlaylistPrint />} />
            <Route path="/users/:id" element={<Profile />} />
            <Route path="/users/:id/cifras" element={<UserCifras />} />
            <Route path="/users/:id/playlists" element={<UserPlaylists />} />
            <Route path="/cifras/:id" element={<CifraView />} />

            {/* Performance */}
            <Route path="/play/:id" element={<PerformanceMode />} />
            <Route path="/play/playlist/:id" element={<PlaylistPerformanceMode />} />

            {/* Perfil público estilo Instagram: /username (precisa ficar por último) */}
            <Route path="/:handle" element={<HandleRoute />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </ToastProvider>
    </Router>
  );
}

export default App;
