import { Navigate, Outlet } from 'react-router-dom';
import { useStore } from '../../store/useStore';

export const PrivateRoute = () => {
    const { isAuthenticated, isAuthChecking } = useStore();

    if (isAuthChecking) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            </div>
        );
    }

    return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace />;
};
