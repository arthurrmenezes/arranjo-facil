import { useState } from 'react';
import { useEscape } from '../../lib/useEscape';
import { keysFor } from '../../lib/constants';
import { capoSuggestions } from '../../lib/musicUtils';
import type { KeyState } from '../../lib/useKeyState';
import { cn } from '../../lib/utils';

interface KeyControlsProps {
    originalKey: string;
    keyState: KeyState;
    /** Fundo dos botões: claro na página da cifra, cinza no modo palco */
    tone?: 'surface' | 'muted';
}

/**
 * Tom e capotraste. O tom é o que soa; com capo, os acordes mostrados são as formas
 * (ex.: tom Bb com capo 3 → acordes na forma de G). Sugere casas com formas fáceis.
 */
export const KeyControls = ({ originalKey, keyState, tone = 'surface' }: KeyControlsProps) => {
    const [open, setOpen] = useState(false);
    useEscape(open, () => setOpen(false));
    const { soundingKey, shapeKey, capo, setCapo, selectKey } = keyState;
    const suggestions = capoSuggestions(soundingKey);

    const buttonClass = tone === 'surface'
        ? 'bg-white dark:bg-dark-surface border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-white/5'
        : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700';

    return (
        <div className="relative flex items-center gap-2">
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
                aria-label={`Tom: ${soundingKey}${capo ? `, capotraste na ${capo}ª casa, forma de ${shapeKey}` : ''}. Trocar tom ou capo`}
                className={cn('flex items-center gap-2 rounded-lg px-3 py-1.5 transition-colors', buttonClass)}
            >
                <span className="text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">Tom</span>
                <span className="font-bold text-primary-600 dark:text-primary-400 min-w-[1.5rem] text-center">{soundingKey}</span>
                {capo > 0 && (
                    <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        capo {capo} · forma {shapeKey}
                    </span>
                )}
            </button>

            {open && (
                <>
                    <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
                    <div className="absolute top-full left-0 mt-2 p-3 bg-white dark:bg-dark-surface rounded-xl shadow-xl border border-gray-100 dark:border-dark-border z-20 w-72 space-y-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Tom</p>
                            <div className="grid grid-cols-4 gap-1">
                                {keysFor(originalKey).map(key => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => selectKey(key)}
                                        className={cn(
                                            'p-2 rounded-lg text-sm font-medium transition-colors',
                                            key === soundingKey
                                                ? 'bg-primary-50 text-primary-600 dark:bg-primary-900/20 dark:text-primary-400'
                                                : 'hover:bg-gray-50 dark:hover:bg-white/5 text-gray-700 dark:text-gray-300',
                                        )}
                                    >
                                        {key}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label htmlFor="capo-select" className="block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                                Capotraste
                            </label>
                            <select
                                id="capo-select"
                                value={capo}
                                onChange={e => setCapo(Number(e.target.value))}
                                className="w-full h-9 rounded-lg border border-gray-300 bg-white px-2 text-sm dark:bg-dark-surface dark:border-dark-border dark:text-white"
                            >
                                <option value={0}>Sem capo</option>
                                {Array.from({ length: 11 }, (_, i) => i + 1).map(n => (
                                    <option key={n} value={n}>{n}ª casa</option>
                                ))}
                            </select>
                            {suggestions.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    <span className="text-xs text-gray-500 dark:text-gray-400 self-center">Formas fáceis:</span>
                                    {suggestions.map(s => (
                                        <button
                                            key={s.capo}
                                            type="button"
                                            onClick={() => setCapo(s.capo)}
                                            className={cn(
                                                'text-xs px-2 py-1 rounded-full border transition-colors',
                                                s.capo === capo
                                                    ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                                                    : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-primary-400',
                                            )}
                                        >
                                            capo {s.capo} · {s.shape}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};
