import Link from 'next/link';
import { Sidebar } from '@/components/Sidebar';

export default function NotFound() {
    return (
        <div className="app-page">
            <Sidebar />
            <main className="flex flex-1 items-center justify-center px-6 pt-20 md:pt-8">
                <div className="max-w-md text-center">
                    <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent-strong)]">
                        404
                    </p>
                    <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-3xl">
                        Page not found
                    </h1>
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--secondary)]">
                        The link may be broken or the page may have moved. Your work is safe.
                    </p>
                    <div className="mt-7 flex flex-wrap justify-center gap-2.5">
                        <Link href="/workers" className="app-btn-primary">
                            Back to Workers
                        </Link>
                        <Link href="/itime" className="app-btn-secondary">
                            Open iTime
                        </Link>
                    </div>
                </div>
            </main>
        </div>
    );
}
