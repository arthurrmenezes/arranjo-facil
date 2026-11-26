import React from 'react';
import { cn } from '../../lib/utils';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
    hoverable?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
    ({ className, hoverable = false, children, ...props }, ref) => {
        return (
            <div
                ref={ref}
                className={cn(
                    'bg-white/90 backdrop-blur-sm rounded-2xl border border-gray-200/70 shadow-soft overflow-hidden dark:bg-dark-surface/90 dark:border-dark-border',
                    hoverable && 'transition-all duration-200 hover:shadow-lift hover:-translate-y-0.5 hover:border-primary-200 cursor-pointer',
                    className
                )}
                {...props}
            >
                {children}
            </div>
        );
    }
);

Card.displayName = 'Card';

export const CardHeader = ({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div className={cn('p-4 border-b border-gray-100 dark:border-dark-border', className)} {...props}>
        {children}
    </div>
);

export const CardContent = ({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div className={cn('p-4', className)} {...props}>
        {children}
    </div>
);

export const CardFooter = ({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div className={cn('p-4 bg-gray-50 border-t border-gray-100 dark:bg-white/5 dark:border-dark-border', className)} {...props}>
        {children}
    </div>
);
