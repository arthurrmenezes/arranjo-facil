import { Navigate, Outlet } from 'react-router-dom';
import { useStore } from '../../store/useStore';

/** Libera as rotas filhas apenas para usuários com papel "admin". */
export const AdminRoute = () => {
    const { isAuthenticated, isAuthChecking, currentUser } = useStore();

    if (isAuthChecking) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            </div>
        );
    }

    if (!isAuthenticated) return <Navigate to="/login" replace />;
    if (currentUser?.role !== 'admin') return <Navigate to="/" replace />;
    return <Outlet />;
};
