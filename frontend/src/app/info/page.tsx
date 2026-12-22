'use client';

import { Sidebar } from '@/components/Sidebar';

export default function InfoPage() {
    return (
        <div className="app-page">
            <Sidebar />
            <main className="w-full flex-1 px-4 pb-20 pt-20 md:px-8 md:pt-8">
                <div className="mx-auto max-w-4xl space-y-6">
                    <div>
                        <p className="app-kicker mb-1.5">Documentation</p>
                        <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-3xl">
                            Rules &amp; formulas
                        </h1>
                        <p className="mt-1 text-sm text-[var(--secondary)]">
                            How your performance score, idle penalty, and bonuses are calculated.
                        </p>
                    </div>

                    {/* Formula Section */}
                    <section className="app-card p-6 space-y-5">
                        <h2 className="text-base font-semibold text-[var(--foreground)]">Performance score formula</h2>

                        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-3.5 font-mono text-xs text-[var(--accent-strong)] md:text-sm">
                            Score = Completion_Rate × Speed_Score × Volume_Bonus × 1000
                        </div>

                        <div className="grid gap-5 md:grid-cols-3">
                            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
                                <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--foreground)]">
                                    1. Completion rate
                                </h3>
                                <p className="mt-2 font-mono text-xs text-[var(--accent-strong)]">
                                    Completed / Total
                                </p>
                                <p className="mt-2 text-xs leading-relaxed text-[var(--secondary)]">
                                    Ratio of finished tasks versus created tasks. Pending tasks lower this multiplier.
                                </p>
                            </div>
                            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
                                <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--foreground)]">
                                    2. Speed score
                                </h3>
                                <p className="mt-2 font-mono text-xs text-[var(--accent-strong)]">
                                    1 / max(Avg_Hours, 0.5)
                                </p>
                                <p className="mt-2 text-xs leading-relaxed text-[var(--secondary)]">
                                    Total tracked time divided by completed tasks. Faster execution increases the multiplier.
                                </p>
                            </div>
                            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
                                <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--foreground)]">
                                    3. Volume bonus
                                </h3>
                                <p className="mt-2 font-mono text-xs text-[var(--accent-strong)]">
                                    log10(Completed + 1) × 2
                                </p>
                                <p className="mt-2 text-xs leading-relaxed text-[var(--secondary)]">
                                    Rewards consistent output with a strong early ramp and sustainable scaling.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* Penalty Section */}
                    <section className="app-card p-6 space-y-4">
                        <div>
                            <h2 className="text-base font-semibold text-[var(--foreground)]">Idle penalty</h2>
                            <p className="mt-1 text-sm text-[var(--secondary)]">
                                The penalty only runs while no task is active. Starting any task stops the deduction immediately.
                            </p>
                        </div>

                        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
                            <ul className="space-y-2.5 text-xs leading-relaxed text-[var(--secondary)]">
                                <li className="flex items-start gap-2.5">
                                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                                    <span>Rate: <strong className="text-[var(--foreground)]">0.001 points per second</strong> (about <strong className="text-[var(--foreground)]">3.6 points per hour</strong>).</span>
                                </li>
                                <li className="flex items-start gap-2.5">
                                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                                    <span>The penalty timeline starts from the later of <strong className="text-[var(--foreground)]">1 Apr 2026, 00:00 IST</strong> and your first tracked task.</span>
                                </li>
                                <li className="flex items-start gap-2.5">
                                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                                    <span>Multiple overlapping tasks count as a single active window — no double protection.</span>
                                </li>
                                <li className="flex items-start gap-2.5">
                                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                                    <span>Deleting all tasks removes the penalty timeline entirely.</span>
                                </li>
                            </ul>
                        </div>
                    </section>

                    {/* Chunking Tip */}
                    <section className="app-card border-[var(--accent-border)] p-6 space-y-3">
                        <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                            <h3 className="text-sm font-semibold text-[var(--accent-strong)]">
                                Pro tip: The Japanese Chunking Technique
                            </h3>
                        </div>
                        <p className="text-xs leading-relaxed text-[var(--secondary)]">
                            Targets ko hmesha chunks mein todo! Break large targets into smaller, manageable chunks and start the timer for each chunk. You finish faster and earn a higher score.
                        </p>
                        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-4 text-xs leading-relaxed text-[var(--secondary)]">
                            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-strong)]">
                                Example
                            </span>
                            <strong className="text-[var(--foreground)]">Organic Chemistry:</strong> If today&apos;s target is 80 questions, split it into{' '}
                            <strong className="text-[var(--accent-strong)]">4 chunks of 20 questions</strong> and time each chunk individually.
                        </div>
                    </section>
                </div>
            </main>
        </div>
    );
}