'use client';

import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface ConfirmOptions {
    title: string;
    description?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
}

interface ConfirmState {
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
}

interface ConfirmContextValue {
    confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<ConfirmState | null>(null);
    const stateRef = useRef<ConfirmState | null>(null);

    const confirm = useCallback((options: ConfirmOptions) => {
        return new Promise<boolean>((resolve) => {
            const next = { options, resolve };
            stateRef.current = next;
            setState(next);
        });
    }, []);

    const close = useCallback((value: boolean) => {
        const current = stateRef.current;
        if (current) {
            current.resolve(value);
        }
        stateRef.current = null;
        setState(null);
    }, []);

    const value = useMemo(() => ({ confirm }), [confirm]);

    return (
        <ConfirmContext.Provider value={value}>
            {children}
            <AnimatePresence>
                {state && (
                    <motion.div
                        className="fixed inset-0 z-[210] flex items-center justify-center p-4"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <div
                            className="absolute inset-0 bg-black/60 backdrop-blur-[3px]"
                            onClick={() => close(false)}
                        />
                        <motion.div
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="confirm-title"
                            initial={{ opacity: 0, y: 10, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.98 }}
                            transition={{ duration: 0.15 }}
                            className="relative w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-[var(--shadow-lg)]"
                        >
                            <h3 id="confirm-title" className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
                                {state.options.title}
                            </h3>
                            {state.options.description && (
                                <p className="mt-2 text-sm leading-relaxed text-[var(--secondary)]">
                                    {state.options.description}
                                </p>
                            )}
                            <div className="mt-6 flex justify-end gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => close(false)}
                                    className="app-btn-secondary"
                                >
                                    {state.options.cancelLabel || 'Cancel'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => close(true)}
                                    autoFocus
                                    className={
                                        state.options.destructive
                                            ? 'inline-flex cursor-pointer items-center justify-center rounded-lg bg-[var(--danger)] px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90'
                                            : 'app-btn-primary'
                                    }
                                >
                                    {state.options.confirmLabel || 'Confirm'}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </ConfirmContext.Provider>
    );
}

export function useConfirm(): ConfirmContextValue {
    const context = useContext(ConfirmContext);
    if (!context) {
        throw new Error('useConfirm must be used inside <ConfirmProvider>');
    }
    return context;
}
