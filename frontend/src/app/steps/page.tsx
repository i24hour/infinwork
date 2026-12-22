'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { compileStepPlan, type StepPlanKind } from '@/lib/steps/compile';

const STORAGE_KEY = 'infinwork.steps.v1';

interface StoredStep {
    id: string;
    text: string;
    done: boolean;
}

interface StoredPlan {
    id: string;
    source: string;
    target: string;
    kind: StepPlanKind;
    steps: StoredStep[];
    createdAt: number;
    updatedAt: number;
}

function newId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
        return crypto.randomUUID();
    }
    return `step-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function planFromSource(source: string): StoredPlan {
    const compiled = compileStepPlan(source);
    const now = Date.now();
    return {
        id: newId(),
        source: compiled.source,
        target: compiled.target,
        kind: compiled.kind,
        steps: compiled.steps.map((text) => ({ id: newId(), text, done: false })),
        createdAt: now,
        updatedAt: now,
    };
}

export default function StepsPage() {
    const [source, setSource] = useState('');
    const [plans, setPlans] = useState<StoredPlan[]>([]);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [hydrated, setHydrated] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw) as { plans?: StoredPlan[]; activeId?: string | null };
                if (Array.isArray(parsed.plans)) {
                    setPlans(parsed.plans);
                    setActiveId(parsed.activeId || parsed.plans[0]?.id || null);
                }
            }
        } catch {
            // A corrupt saved plan should not block a new one.
        } finally {
            setHydrated(true);
        }
    }, []);

    useEffect(() => {
        if (!hydrated) return;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ plans, activeId }));
    }, [hydrated, plans, activeId]);

    const active = plans.find((plan) => plan.id === activeId) || null;
    const doneCount = active?.steps.filter((step) => step.done).length || 0;
    const total = active?.steps.length || 0;
    const current = active?.steps.find((step) => !step.done) || null;
    const complete = Boolean(active && total > 0 && doneCount === total);
    const progress = total ? Math.round((doneCount / total) * 100) : 0;

    const otherPlans = useMemo(
        () => plans.filter((plan) => plan.id !== activeId),
        [plans, activeId]
    );

    const updateActive = (patch: (plan: StoredPlan) => StoredPlan) => {
        if (!activeId) return;
        setPlans((currentPlans) =>
            currentPlans.map((plan) => (plan.id === activeId ? patch(plan) : plan))
        );
    };

    const makeSteps = () => {
        try {
            const plan = planFromSource(source);
            setPlans((currentPlans) => [plan, ...currentPlans].slice(0, 20));
            setActiveId(plan.id);
            setError(null);
            setSource('');
        } catch (compileError) {
            setError(compileError instanceof Error ? compileError.message : 'Could not make the steps.');
            inputRef.current?.focus();
        }
    };

    const toggleStep = (stepId: string) => {
        updateActive((plan) => ({
            ...plan,
            updatedAt: Date.now(),
            steps: plan.steps.map((step) => (step.id === stepId ? { ...step, done: !step.done } : step)),
        }));
    };

    const editStep = (stepId: string, text: string) => {
        updateActive((plan) => ({
            ...plan,
            updatedAt: Date.now(),
            steps: plan.steps.map((step) => (step.id === stepId ? { ...step, text } : step)),
        }));
    };

    const addStep = () => {
        updateActive((plan) => ({
            ...plan,
            updatedAt: Date.now(),
            steps: [...plan.steps, { id: newId(), text: 'New step', done: false }],
        }));
    };

    return (
        <div className="app-page">
            <Sidebar />
            <main className="w-full flex-1 px-4 pb-24 pt-20 md:px-8 md:pb-12 md:pt-8">
                <div className="mx-auto max-w-3xl space-y-6">
                    <div>
                        <p className="app-kicker mb-1.5">Execution</p>
                        <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-3xl">
                            Step-by-step
                        </h1>
                        <p className="mt-1 text-sm text-[var(--secondary)]">
                            Describe the procedure or the work you are going to do. Steps stay here until the target is complete.
                        </p>
                    </div>

                    <form
                        className="app-card space-y-3 p-5"
                        onSubmit={(event) => {
                            event.preventDefault();
                            makeSteps();
                        }}
                    >
                        <label className="block text-xs font-medium text-[var(--secondary)]" htmlFor="step-source">
                            The work
                        </label>
                        <textarea
                            id="step-source"
                            ref={inputRef}
                            value={source}
                            onChange={(event) => setSource(event.target.value)}
                            rows={5}
                            placeholder="Example: First write the brief. Then design the screen. Finally ship it on the phone."
                            className="app-input resize-y leading-relaxed"
                        />
                        {error ? <p className="text-xs text-[var(--danger)]">{error}</p> : null}
                        <div className="pt-1">
                            <button type="submit" className="app-btn-primary">
                                Make steps
                            </button>
                        </div>
                    </form>

                    {active ? (
                        <section className="app-card space-y-4 p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <p className="app-kicker">
                                        {active.kind === 'procedure' ? 'From your procedure' : 'From the work'}
                                    </p>
                                    <h2 className="mt-1 text-lg font-semibold tracking-tight text-[var(--foreground)]">
                                        {active.target}
                                    </h2>
                                </div>
                                <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-[var(--secondary)]">
                                    {doneCount} / {total}
                                </span>
                            </div>

                            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
                                <div
                                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>

                            {complete ? (
                                <div className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3.5">
                                    <p className="text-sm font-semibold text-[var(--accent-strong)]">Target complete</p>
                                    <p className="mt-0.5 text-xs text-[var(--secondary)]">Every step for this work is done.</p>
                                </div>
                            ) : current ? (
                                <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)]/70 px-4 py-4">
                                    <p className="app-kicker">
                                        Current step {active.steps.findIndex((step) => step.id === current.id) + 1}
                                    </p>
                                    <p className="mt-1.5 text-base font-medium text-[var(--foreground)]">{current.text}</p>
                                    <button
                                        type="button"
                                        onClick={() => toggleStep(current.id)}
                                        className="app-btn-primary mt-3.5"
                                    >
                                        Mark step done
                                    </button>
                                </div>
                            ) : null}

                            <ol className="space-y-2">
                                {active.steps.map((step, index) => (
                                    <li
                                        key={step.id}
                                        className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--background)]/40 px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]"
                                    >
                                        <button
                                            type="button"
                                            aria-pressed={step.done}
                                            aria-label={step.done ? `Reopen step ${index + 1}` : `Mark step ${index + 1} done`}
                                            onClick={() => toggleStep(step.id)}
                                            className={`mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border text-[11px] font-semibold transition-colors ${
                                                step.done
                                                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                                    : 'border-[var(--border-strong)] text-[var(--muted)] hover:border-[var(--accent-border)]'
                                            }`}
                                        >
                                            {step.done ? '✓' : index + 1}
                                        </button>
                                        <input
                                            value={step.text}
                                            aria-label={`Step ${index + 1}`}
                                            onChange={(event) => editStep(step.id, event.target.value)}
                                            className={`w-full bg-transparent text-sm outline-none ${
                                                step.done ? 'text-[var(--muted)] line-through' : 'text-[var(--foreground)]'
                                            }`}
                                        />
                                    </li>
                                ))}
                            </ol>
                            <button
                                type="button"
                                onClick={addStep}
                                className="app-btn-secondary text-xs"
                            >
                                + Add step
                            </button>
                        </section>
                    ) : (
                        <div className="app-card px-6 py-10 text-center text-xs text-[var(--muted)]">
                            No steps yet. Describe the work above to generate a checklist.
                        </div>
                    )}

                    {otherPlans.length > 0 ? (
                        <section className="space-y-2">
                            <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                                Earlier work
                            </h2>
                            <div className="app-card overflow-hidden">
                                {otherPlans.map((plan) => {
                                    const finished = plan.steps.every((step) => step.done);
                                    return (
                                        <button
                                            key={plan.id}
                                            type="button"
                                            onClick={() => setActiveId(plan.id)}
                                            className="flex w-full cursor-pointer items-center justify-between border-b border-[var(--border)] px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-[var(--surface-2)]/60"
                                        >
                                            <span className="text-sm font-medium text-[var(--foreground)]">{plan.target}</span>
                                            <span className={`text-xs font-medium ${finished ? 'text-[var(--accent-strong)]' : 'text-[var(--muted)]'}`}>
                                                {finished ? 'Complete' : 'In progress'}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                    ) : null}
                </div>
            </main>
        </div>
    );
}
