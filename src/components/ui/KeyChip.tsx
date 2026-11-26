import { cn } from '../../lib/utils';

/** Selo do tom da música (ex.: G, Am, F#). Uma cor só, discreta. */
export const KeyChip = ({ value, className }: { value: string; className?: string }) => (
    <span
        className={cn(
            'inline-flex items-center justify-center h-7 px-2.5 whitespace-nowrap rounded-lg font-mono text-xs font-bold',
            'bg-gray-100 text-gray-700 ring-1 ring-inset ring-gray-200 dark:bg-white/5 dark:text-gray-200 dark:ring-white/10',
            className
        )}
        title={`Tom: ${value}`}
    >
        <span className="font-sans font-semibold text-[10px] uppercase tracking-wide text-gray-400 dark:text-gray-500 mr-1">Tom</span>
        {value}
    </span>
);
