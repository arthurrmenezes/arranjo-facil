import { cn } from '../../lib/utils';
import { User } from 'lucide-react';
import { mediaUrl } from '../../lib/media';

interface AvatarProps {
    src?: string;
    alt?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    className?: string;
}

export const Avatar = ({ src, alt, size = 'md', className }: AvatarProps) => {
    const sizes = {
        sm: 'h-8 w-8',
        md: 'h-10 w-10',
        lg: 'h-16 w-16',
        xl: 'h-24 w-24',
    };

    return (
        <div
            className={cn(
                'relative inline-block rounded-full overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700',
                sizes[size],
                className
            )}
        >
            {src ? (
                <img
                    src={mediaUrl(src)}
                    alt={alt || 'Avatar'}
                    className="h-full w-full object-cover"
                />
            ) : (
                <div className="h-full w-full flex items-center justify-center text-gray-400">
                    <User className={cn(
                        size === 'sm' ? 'h-4 w-4' :
                            size === 'md' ? 'h-6 w-6' :
                                size === 'lg' ? 'h-8 w-8' : 'h-12 w-12'
                    )} />
                </div>
            )}
        </div>
    );
};
