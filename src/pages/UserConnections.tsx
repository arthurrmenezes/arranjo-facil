import { mediaUrl, profilePath } from '../lib/media';
import React, { useEffect } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { User, ArrowLeft } from 'lucide-react';

import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';

const UserConnections = () => {
    const { id } = useParams<{ id: string }>();
    const location = useLocation();
    const {
        userConnections,
        fetchUserFollowing,
        fetchUserFollowers,
        isLoading,
        currentUser,
        toggleFollow
    } = useStore();

    const isFollowingPage = location.pathname.includes('following');
    const title = isFollowingPage ? 'Seguindo' : 'Seguidores';
    const users = isFollowingPage ? userConnections.following : userConnections.followers;

    useEffect(() => {
        if (id) {
            if (isFollowingPage) {
                fetchUserFollowing(id);
            } else {
                fetchUserFollowers(id);
            }
        }
    }, [id, isFollowingPage, fetchUserFollowing, fetchUserFollowers]);

    const handleToggleFollow = async (userId: string) => {
        await toggleFollow(userId);
        // Refresh the list to update button state
        if (id) {
            if (isFollowingPage) {
                fetchUserFollowing(id);
            } else {
                fetchUserFollowers(id);
            }
        }
    };

    return (
        <Layout>
            <div className="container mx-auto px-4 py-8">
                <div className="mb-8">
                    <Link
                        to={`/users/${id}`}
                        className="inline-flex items-center text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white mb-4 transition-colors"
                    >
                        <ArrowLeft className="w-5 h-5 mr-2" />
                        Voltar para o perfil
                    </Link>
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{title}</h1>
                </div>

                {isLoading ? (
                    <div className="flex justify-center py-12">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {users.map((user) => (
                            <div key={user.id} className="bg-white dark:bg-dark-surface rounded-xl p-6 border border-gray-100 dark:border-dark-border hover:shadow-md transition-all">
                                <div className="flex items-center justify-between">
                                    <Link to={profilePath(user)} className="flex items-center space-x-4 group">
                                        <div className="w-16 h-16 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden border-2 border-transparent group-hover:border-primary-500 transition-all">
                                            {user.avatar ? (
                                                <img src={mediaUrl(user.avatar)} alt={user.name} className="w-full h-full object-cover" />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center text-gray-400 dark:text-gray-500">
                                                    <User className="w-8 h-8" />
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <h3 className="text-lg font-semibold text-gray-900 dark:text-white group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                                                {user.name}
                                            </h3>
                                            <p className="text-sm text-gray-500 dark:text-gray-400">@{user.username}</p>
                                            {user.bio && (
                                                <p className="text-sm text-gray-600 dark:text-gray-500 mt-1 line-clamp-1">{user.bio}</p>
                                            )}
                                        </div>
                                    </Link>

                                    {currentUser && currentUser.id !== user.id && (
                                        <Button
                                            size="sm"
                                            variant={user.isFollowing ? "secondary" : "primary"}
                                            onClick={() => handleToggleFollow(user.id)}
                                            className={user.isFollowing ? "bg-gray-200 text-gray-900 hover:bg-gray-300 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600" : ""}
                                        >
                                            {user.isFollowing ? 'Seguindo' : 'Seguir'}
                                        </Button>
                                    )}
                                </div>
                                <div className="mt-4 flex items-center justify-between text-sm text-gray-500 dark:text-gray-400 border-t border-gray-100 dark:border-dark-border pt-4">
                                    <div>
                                        <span className="font-medium text-gray-900 dark:text-white">{user.followers || 0}</span> seguidores
                                    </div>
                                    <div>
                                        <span className="font-medium text-gray-900 dark:text-white">{user.following || 0}</span> seguindo
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {!isLoading && users.length === 0 && (
                    <div className="text-center py-12 text-gray-400">
                        <User className="w-16 h-16 mx-auto mb-4 opacity-20" />
                        <p className="text-lg">Nenhum usuário encontrado.</p>
                    </div>
                )}
            </div>
        </Layout>
    );
};

export default UserConnections;
