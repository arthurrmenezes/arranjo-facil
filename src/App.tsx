import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Home } from './pages/Home';
import { Login, Signup } from './pages/Auth';
import { Feed } from './pages/Feed';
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
import { SearchResults } from './pages/SearchResults';
import { PerformanceMode } from './pages/PerformanceMode';
import { useStore } from './store/useStore';
import { ToastProvider } from './components/ui/Toast';
import { PrivateRoute } from './components/auth/PrivateRoute';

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

          {/* Auth */}
          <Route path="/login" element={!isAuthenticated ? <Login /> : <Navigate to="/" />} />
          <Route path="/signup" element={!isAuthenticated ? <Signup /> : <Navigate to="/" />} />

          {/* Protected Routes */}
          <Route element={<PrivateRoute />}>
            {/* Cifras */}
            <Route path="/cifras" element={<CifraIndex />} />
            <Route path="/cifras/top" element={<TopCifras />} />
            <Route path="/cifras/new" element={<CifraEditor />} />
            <Route path="/cifras/:id/edit" element={<CifraEditor />} />

            {/* Playlists */}
            <Route path="/playlists" element={<PlaylistIndex />} />
            <Route path="/playlists/top" element={<TopPlaylists />} />
            <Route path="/playlists/:id" element={<PlaylistDetail />} />

            {/* Social */}
            <Route path="/feed" element={<Feed />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/users/:id" element={<Profile />} />
            <Route path="/users/:id/cifras" element={<UserCifras />} />
            <Route path="/users/:id/playlists" element={<UserPlaylists />} />
            <Route path="/settings" element={<Settings />} />
          </Route>

          {/* Public Cifra View (optional, but usually viewing is public) */}
          <Route path="/cifras/:id" element={<CifraView />} />

          {/* Performance */}
          <Route path="/play/:id" element={<PerformanceMode />} />
          <Route path="/play/playlist/:id" element={<div>Playlist Player (To be implemented)</div>} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </ToastProvider>
    </Router>
  );
}

export default App;
