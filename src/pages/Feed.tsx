import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MessageCircle, Share2, Image, Music, PlayCircle } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Layout } from '../components/layout/Layout';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';
import { Card, CardContent, CardHeader, CardFooter } from '../components/ui/Card';
import { useToast } from '../components/ui/Toast';
import { formatTimeAgo } from '../lib/utils';

export const Feed = () => {
    const { feed, users, cifras, playlists, currentUser, addFeedPost, isAuthenticated, fetchFeed, fetchCifras, fetchPlaylists, toggleLikePost, addCommentToPost } = useStore();
    const { toast } = useToast();
    const [newPostContent, setNewPostContent] = useState('');
    const [isPosting, setIsPosting] = useState(false);
    const [commentingPostId, setCommentingPostId] = useState<string | null>(null);
    const [commentContent, setCommentContent] = useState('');

    useEffect(() => {
        fetchFeed();
        if (cifras.length === 0) fetchCifras();
        if (playlists.length === 0) fetchPlaylists();
    }, [fetchFeed, fetchCifras, fetchPlaylists, cifras.length, playlists.length]);

    const handlePost = async () => {
        if (!newPostContent.trim()) return;

        if (!currentUser) {
            toast('Faça login para publicar', 'error');
            return;
        }

        setIsPosting(true);
        try {
            await addFeedPost({
                authorId: currentUser.id,
                content: newPostContent,
            });

            setNewPostContent('');
            toast('Post publicado!', 'success');
        } catch (error) {
            toast('Erro ao publicar post', 'error');
        } finally {
            setIsPosting(false);
        }
    };

    const handleLike = (postId: string) => {
        if (!currentUser) {
            toast('Faça login para curtir', 'error');
            return;
        }
        toggleLikePost(postId);
    };

    const handleComment = async (postId: string) => {
        if (!commentContent.trim()) return;

        if (!currentUser) {
            toast('Faça login para comentar', 'error');
            return;
        }

        try {
            await addCommentToPost(postId, commentContent);
            setCommentContent('');
            setCommentingPostId(null);
            toast('Comentário adicionado!', 'success');
        } catch (error) {
            toast('Erro ao comentar', 'error');
        }
    };

    const getAuthor = (id: string) => users.find(u => u.id === id);
    const getCifra = (id?: string) => id ? cifras.find(c => c.id === id) : undefined;
    const getPlaylist = (id?: string) => id ? playlists.find(p => p.id === id) : undefined;

    return (
        <Layout>
            <div className="max-w-2xl mx-auto space-y-6">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Feed</h1>

                {/* Composer */}
                {isAuthenticated && (
                    <Card className="p-4">
                        <div className="flex gap-4">
                            <Avatar src={currentUser?.avatar} />
                            <div className="flex-1 space-y-3">
                                <textarea
                                    className="w-full bg-transparent border-none focus:ring-0 resize-none text-lg placeholder:text-gray-400"
                                    placeholder="O que você está tocando hoje?"
                                    rows={2}
                                    value={newPostContent}
                                    onChange={(e) => setNewPostContent(e.target.value)}
                                />
                                <div className="flex items-center justify-between border-t border-gray-100 dark:border-dark-border pt-3">
                                    <div className="flex gap-2">
                                        <Button variant="ghost" size="icon" className="text-primary-600">
                                            <Image className="h-5 w-5" />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="text-primary-600">
                                            <Music className="h-5 w-5" />
                                        </Button>
                                    </div>
                                    <Button size="sm" onClick={handlePost} disabled={!newPostContent.trim() || isPosting} isLoading={isPosting}>
                                        {isPosting ? 'Publicando...' : 'Publicar'}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </Card>
                )}

                {/* Feed List */}
                <div className="space-y-4">
                    {feed.map((post) => {
                        const author = getAuthor(post.authorId);
                        const relatedCifra = getCifra(post.relatedCifraId);
                        const relatedPlaylist = getPlaylist(post.relatedPlaylistId);

                        return (
                            <Card key={post.id}>
                                <CardHeader className="flex items-center gap-3 pb-2">
                                    <Avatar src={author?.avatar} />
                                    <div className="flex-1">
                                        <p className="font-semibold text-gray-900 dark:text-white">{author?.name}</p>
                                        <p className="text-xs text-gray-500">{formatTimeAgo(post.createdAt)}</p>
                                    </div>
                                </CardHeader>

                                <CardContent className="py-2 space-y-4">
                                    <p className="text-gray-800 dark:text-gray-200 whitespace-pre-wrap">{post.content}</p>

                                    {post.mediaUrl && post.mediaType === 'image' && (
                                        <img src={post.mediaUrl} alt="Post media" className="rounded-xl w-full object-cover max-h-96" />
                                    )}

                                    {relatedCifra && (
                                        <Link to={`/cifras/${relatedCifra.id}`}>
                                            <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-3 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors">
                                                <div className="bg-primary-100 dark:bg-primary-900/30 p-3 rounded-lg text-primary-600">
                                                    <Music className="h-6 w-6" />
                                                </div>
                                                <div>
                                                    <p className="font-semibold text-gray-900 dark:text-white">{relatedCifra.title}</p>
                                                    <p className="text-sm text-gray-500">{relatedCifra.artist}</p>
                                                </div>
                                            </div>
                                        </Link>
                                    )}

                                    {relatedPlaylist && (
                                        <Link to={`/playlists/${relatedPlaylist.id}`}>
                                            <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-3 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors">
                                                <div className="bg-secondary-100 dark:bg-secondary-900/30 p-3 rounded-lg text-secondary-600">
                                                    <PlayCircle className="h-6 w-6" />
                                                </div>
                                                <div>
                                                    <p className="font-semibold text-gray-900 dark:text-white">{relatedPlaylist.title}</p>
                                                    <p className="text-sm text-gray-500">{relatedPlaylist.musics?.length || 0} músicas</p>
                                                </div>
                                            </div>
                                        </Link>
                                    )}
                                </CardContent>

                                <CardFooter className="flex flex-col gap-2">
                                    <div className="flex items-center justify-between w-full py-2">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            leftIcon={<Heart className={`h-4 w-4 ${post.likes > 0 ? 'fill-red-500 text-red-500' : ''}`} />}
                                            onClick={() => handleLike(post.id)}
                                        >
                                            {post.likes}
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            leftIcon={<MessageCircle className="h-4 w-4" />}
                                            onClick={() => setCommentingPostId(commentingPostId === post.id ? null : post.id)}
                                        >
                                            {post.comments}
                                        </Button>
                                        <Button variant="ghost" size="sm" leftIcon={<Share2 className="h-4 w-4" />}>
                                            Compartilhar
                                        </Button>
                                    </div>

                                    {commentingPostId === post.id && (
                                        <div className="w-full flex gap-2 pt-2 border-t border-gray-100 dark:border-dark-border">
                                            <input
                                                className="flex-1 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                                                placeholder="Escreva um comentário..."
                                                value={commentContent}
                                                onChange={(e) => setCommentContent(e.target.value)}
                                                onKeyDown={(e) => e.key === 'Enter' && handleComment(post.id)}
                                                autoFocus
                                            />
                                            <Button size="sm" onClick={() => handleComment(post.id)} disabled={!commentContent.trim()}>
                                                Enviar
                                            </Button>
                                        </div>
                                    )}
                                </CardFooter>
                            </Card>
                        );
                    })}
                </div>
            </div>
        </Layout>
    );
};
