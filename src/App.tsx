import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Home } from './pages/Home';
import { Login, Signup } from './pages/Auth';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { EmailConfirmation } from './pages/EmailConfirmation';
import { RegistrationSuccess } from './pages/RegistrationSuccess';

import { Profile } from './pages/Profile';
import { Settings } from './pages/Settings';
import { CifraIndex } from './pages/CifraIndex';
import { CifraView } from './pages/CifraView';
import { CifraEditor } from './pages/CifraEditor';
import { TopCifras } from './pages/TopCifras';
import { PlaylistIndex } from './pages/PlaylistIndex';
import { TopPlaylists } from './pages/TopPlaylists';
import { PlaylistDetail } from './pages/PlaylistDetail';
import { UserCifras } from './pages/UserCifras';
import { UserPlaylists } from './pages/UserPlaylists';
import UserConnections from './pages/UserConnections';
import { SearchResults } from './pages/SearchResults';
import { PerformanceMode } from './pages/PerformanceMode';
import { PlaylistPerformanceMode } from './pages/PlaylistPerformanceMode';
import { useStore } from './store/useStore';
import { ToastProvider } from './components/ui/Toast';
import { PrivateRoute } from './components/auth/PrivateRoute';
import { AdminRoute } from './components/auth/AdminRoute';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminUsers } from './pages/admin/AdminUsers';
import { AdminMusics } from './pages/admin/AdminMusics';
import { AdminMusicEditor } from './pages/admin/AdminMusicEditor';
import { AdminPlaylists } from './pages/admin/AdminPlaylists';
import { AdminReports } from './pages/admin/AdminReports';
import { AdminLogs } from './pages/admin/AdminLogs';
import { Policies } from './pages/Policies';

function App() {
  const { isAuthenticated, checkAuth } = useStore(); // Destructured checkAuth

  useEffect(() => {
    checkAuth();
  }, [checkAuth]); // Added useEffect hook

  return (
    <Router>
      <ToastProvider>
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
          <Route path="/registration-success" element={<RegistrationSuccess />} />

          {/* Protected Routes */}
          <Route element={<PrivateRoute />}>
            {/* Cifras */}
            <Route path="/cifras" element={<CifraIndex />} />
            <Route path="/cifras/new" element={<CifraEditor />} />
            <Route path="/cifras/:id/edit" element={<CifraEditor />} />

            {/* Playlists */}
            <Route path="/playlists" element={<PlaylistIndex />} />

            {/* Social */}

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
          <Route path="/users/:id" element={<Profile />} />
          <Route path="/users/:id/cifras" element={<UserCifras />} />
          <Route path="/users/:id/playlists" element={<UserPlaylists />} />

          {/* Public Cifra View (optional, but usually viewing is public) */}
          <Route path="/cifras/:id" element={<CifraView />} />

          {/* Performance */}
          <Route path="/play/:id" element={<PerformanceMode />} />
          <Route path="/play/playlist/:id" element={<PlaylistPerformanceMode />} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </ToastProvider>
    </Router>
  );
}

export default App;
