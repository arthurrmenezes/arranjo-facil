import React, { createContext, useContext, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ToastType = 'success' | 'error' | 'info';

interface Toast {
    id: string;
    message: string;
    type: ToastType;
}

interface ToastContextType {
    toast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const useToast = () => {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used within a ToastProvider');
    }
    return context;
};

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
    const [toasts, setToasts] = useState<Toast[]>([]);

    const removeToast = useCallback((id: string) => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, []);

    const toast = useCallback((message: string, type: ToastType = 'info') => {
        const id = Math.random().toString(36).substring(2, 9);
        setToasts((prev) => [...prev, { id, message, type }]);
        setTimeout(() => removeToast(id), 3000);
    }, [removeToast]);

    return (
        <ToastContext.Provider value={{ toast }}>
            {children}
            {createPortal(
                <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
                    {toasts.map((t) => (
                        <div
                            key={t.id}
                            className={cn(
                                'flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg min-w-[300px] animate-slide-up transition-all',
                                t.type === 'success' && 'bg-white border-l-4 border-green-500 text-gray-800 dark:bg-dark-surface dark:text-white',
                                t.type === 'error' && 'bg-white border-l-4 border-red-500 text-gray-800 dark:bg-dark-surface dark:text-white',
                                t.type === 'info' && 'bg-white border-l-4 border-blue-500 text-gray-800 dark:bg-dark-surface dark:text-white'
                            )}
                        >
                            {t.type === 'success' && <CheckCircle className="h-5 w-5 text-green-500" />}
                            {t.type === 'error' && <AlertCircle className="h-5 w-5 text-red-500" />}
                            {t.type === 'info' && <Info className="h-5 w-5 text-blue-500" />}

                            <p className="flex-1 text-sm font-medium">{t.message}</p>

                            <button
                                onClick={() => removeToast(t.id)}
                                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    ))}
                </div>,
                document.body
            )}
        </ToastContext.Provider>
    );
};
