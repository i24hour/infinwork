'use client';

import { useEffect } from 'react';

export default function ErrorPage({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--background)] px-6">
            <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-[var(--shadow-sm)]">
                <p className="mb-2.5 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[var(--danger)]">
                    Workspace error
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)]">
                    Something broke mid-run
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--secondary)]">
                    Your tasks and score are stored server-side. Try loading this view again.
                </p>
                {error.digest && (
                    <p className="mt-3 font-mono text-[11px] text-[var(--muted)]">ref: {error.digest}</p>
                )}
                <button
                    type="button"
                    onClick={reset}
                    className="app-btn-primary mt-6"
                >
                    Try again
                </button>
            </div>
        </div>
    );
}
