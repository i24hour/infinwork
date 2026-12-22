'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { Sidebar } from '@/components/Sidebar';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm-dialog';
import Link from 'next/link';
import {
    fetchWithCache,
    getCachedData,
    invalidateCache,
    prefetchJson,
    setCachedData,
} from '@/lib/client-cache';

interface SFTrackerItem {
    _id: string;
    target: string;
    successCondition: string;
    status: 'Pending' | 'Success' | 'Failure';
    failureReason: string;
    createdAt: string;
}

interface SFLeaderboardUser {
    publicId: string | null;
    username: string;
    image: string | null;
    totalTasks: number;
    successTasks: number;
    failureTasks: number;
    successRate?: number;
}

export default function SFTrackerPage() {
    const { status } = useSession();
    const { toast } = useToast();
    const { confirm: confirmAction } = useConfirm();
    const initialTargets = getCachedData<{ targets?: SFTrackerItem[] }>('/api/sf-tracker');
    const initialLeaderboard = getCachedData<{ leaderboard?: SFLeaderboardUser[] }>('/api/sf-tracker/all');
    const [targets, setTargets] = useState<SFTrackerItem[]>(() => initialTargets?.targets || []);
    const [leaderboard, setLeaderboard] = useState<SFLeaderboardUser[]>(() => initialLeaderboard?.leaderboard || []);
    const [isLoading, setIsLoading] = useState<boolean>(() => !initialTargets);
    const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [activeTab, setActiveTab] = useState<'my' | 'all'>('my');
    
    // Form State
    const [newTarget, setNewTarget] = useState('');
    const [newCondition, setNewCondition] = useState('');

    // Failure Modal State
    const [failureModalOpen, setFailureModalOpen] = useState(false);
    const [failingTargetId, setFailingTargetId] = useState<string | null>(null);
    const [failureReason, setFailureReason] = useState('');

    useEffect(() => {
        if (status === 'unauthenticated') {
            // Never keep a previous account's private targets in view.
            setTargets([]);
            setLeaderboard([]);
            setIsLoading(false);
            setIsLeaderboardLoading(false);
            return;
        }
        fetchTargets();
    }, [status]);

    useEffect(() => {
        if (activeTab === 'all') {
            fetchLeaderboard();
        }
    }, [activeTab]);

    const fetchLeaderboard = async () => {
        if (leaderboard.length === 0 && !getCachedData('/api/sf-tracker/all')) {
            setIsLeaderboardLoading(true);
        }
        try {
            const data = await fetchWithCache<{ leaderboard?: SFLeaderboardUser[] }>('/api/sf-tracker/all', {
                dedupingIntervalMs: 3000,
            });
            if (data.leaderboard) {
                setLeaderboard(data.leaderboard);
            }
        } catch (error) {
            console.error('Failed to fetch leaderboard:', error);
        } finally {
            setIsLeaderboardLoading(false);
        }
    };

    const fetchTargets = async () => {
        try {
            const data = await fetchWithCache<{ targets?: SFTrackerItem[] }>('/api/sf-tracker', {
                dedupingIntervalMs: 2000,
            });
            if (data.targets) {
                setTargets(data.targets);
            }
        } catch (error) {
            console.error('Failed to fetch targets:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreateTarget = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTarget.trim() || !newCondition.trim()) return;

        setIsSubmitting(true);
        try {
            const res = await fetch('/api/sf-tracker', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ target: newTarget, successCondition: newCondition }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || 'Failed to create target');
            if (data.target) {
                setTargets(prev => {
                    const next = [data.target, ...prev];
                    setCachedData('/api/sf-tracker', { targets: next });
                    return next;
                });
                invalidateCache('/api/sf-tracker/all');
                setNewTarget('');
                setNewCondition('');
                toast({ variant: 'success', title: 'Target locked', description: 'Now execute it.' });
            }
        } catch (error) {
            console.error('Failed to create target:', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleMarkSuccess = async (id: string) => {
        try {
            const res = await fetch(`/api/sf-tracker/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'Success' }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data?.error || 'Failed to mark success');
            }
            setTargets(prev => {
                const next = prev.map(t => t._id === id
                    ? { ...t, status: 'Success' as const, failureReason: '' }
                    : t);
                setCachedData('/api/sf-tracker', { targets: next });
                return next;
            });
            invalidateCache('/api/sf-tracker/all');
            toast({ variant: 'success', title: 'Success logged' });
        } catch (error) {
            console.error('Failed to mark success:', error);
        }
    };

    const handleMarkFailureClick = (id: string) => {
        setFailingTargetId(id);
        setFailureReason('');
        setFailureModalOpen(true);
    };

    const submitFailure = async () => {
        if (!failingTargetId || !failureReason.trim()) return;
        
        setIsSubmitting(true);
        try {
            const res = await fetch(`/api/sf-tracker/${failingTargetId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'Failure', failureReason: failureReason }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data?.error || 'Failed to mark failure');
            }
            setTargets(prev => {
                const next = prev.map(t =>
                    t._id === failingTargetId
                        ? { ...t, status: 'Failure' as const, failureReason }
                        : t
                );
                setCachedData('/api/sf-tracker', { targets: next });
                return next;
            });
            invalidateCache('/api/sf-tracker/all');
            setFailureModalOpen(false);
            toast({ variant: 'info', title: 'Failure logged', description: 'Acknowledged and recorded.' });
        } catch (error) {
            console.error('Failed to submit failure:', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async (id: string) => {
        const confirmed = await confirmAction({
            title: 'Delete this tracker?',
            description: 'The target, status and failure reason will be removed permanently.',
            confirmLabel: 'Delete tracker',
            destructive: true,
        });
        if (!confirmed) return;
        try {
            const res = await fetch(`/api/sf-tracker/${id}`, { method: 'DELETE' });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data?.error || 'Failed to delete target');
            }
            setTargets(prev => {
                const next = prev.filter(t => t._id !== id);
                setCachedData('/api/sf-tracker', { targets: next });
                return next;
            });
            invalidateCache('/api/sf-tracker/all');
            toast({ variant: 'success', title: 'Tracker deleted' });
        } catch (error) {
            console.error('Failed to delete target:', error);
        }
    };

    const pendingTargets = targets.filter(t => t.status === 'Pending');
    const historyTargets = targets.filter(t => t.status !== 'Pending');

    return (
        <div className="app-page">
            <Sidebar />
            <main className="w-full flex-1 px-4 pb-20 pt-20 md:px-8 md:pt-8">
                <div className="mx-auto max-w-5xl space-y-6">
                    {/* Header */}
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="app-kicker mb-1.5">Accountability</p>
                            <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-3xl">
                                SF Tracker
                            </h1>
                            <p className="mt-1 max-w-2xl text-sm text-[var(--secondary)]">
                                Binary execution: Success or Failure. Lock a target, define the exact condition, and log the outcome.
                            </p>
                        </div>

                        <div className="app-tab-group w-fit self-start sm:self-auto">
                            <button
                                type="button"
                                onClick={() => setActiveTab('my')}
                                className={`app-tab ${activeTab === 'my' ? 'app-tab-active' : ''}`}
                            >
                                My SF
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('all')}
                                onMouseEnter={() => prefetchJson('/api/sf-tracker/all', 15000)}
                                className={`app-tab ${activeTab === 'all' ? 'app-tab-active' : ''}`}
                            >
                                All SF
                            </button>
                        </div>
                    </div>

                    <AnimatePresence mode="wait">
                        {activeTab === 'my' ? (
                            <motion.div
                                key="my-sf"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -8 }}
                                transition={{ duration: 0.16 }}
                                className="space-y-6"
                            >
                                {/* Stats */}
                                <div className="grid grid-cols-3 gap-3">
                                    <div className="app-card px-4 py-3.5">
                                        <p className="text-xs font-medium text-[var(--muted)]">Targets</p>
                                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--foreground)]">
                                            {targets.length}
                                        </p>
                                    </div>
                                    <div className="app-card px-4 py-3.5">
                                        <p className="text-xs font-medium text-[var(--muted)]">Success</p>
                                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-strong)]">
                                            {targets.filter(t => t.status === 'Success').length}
                                        </p>
                                    </div>
                                    <div className="app-card px-4 py-3.5">
                                        <p className="text-xs font-medium text-[var(--muted)]">Failure</p>
                                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--danger)]">
                                            {targets.filter(t => t.status === 'Failure').length}
                                        </p>
                                    </div>
                                </div>

                                {/* Creation Form */}
                                <div className="app-card p-5">
                                    <h2 className="mb-4 text-sm font-semibold text-[var(--foreground)]">Lock a new target</h2>
                                    <form onSubmit={handleCreateTarget} className="space-y-3.5">
                                        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                                            <div>
                                                <label className="mb-1.5 block text-xs font-medium text-[var(--secondary)]">Target / Goal</label>
                                                <input
                                                    type="text"
                                                    value={newTarget}
                                                    onChange={(e) => setNewTarget(e.target.value)}
                                                    placeholder="e.g. Ship v2 onboarding"
                                                    className="app-input"
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1.5 block text-xs font-medium text-[var(--secondary)]">
                                                    Success condition <span className="text-[var(--muted)]">(binary)</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    value={newCondition}
                                                    onChange={(e) => setNewCondition(e.target.value)}
                                                    placeholder="e.g. Merged to main and verified in production"
                                                    className="app-input"
                                                    required
                                                />
                                            </div>
                                        </div>
                                        <div className="pt-1">
                                            <button
                                                type="submit"
                                                disabled={isSubmitting || !newTarget.trim() || !newCondition.trim()}
                                                className="app-btn-primary w-full sm:w-auto"
                                            >
                                                {isSubmitting ? 'Locking…' : 'Lock target'}
                                            </button>
                                        </div>
                                    </form>
                                </div>

                                {/* Pending Targets */}
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2.5">
                                        <h2 className="text-sm font-semibold text-[var(--foreground)]">Active pursuit</h2>
                                        <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--secondary)] tabular-nums">
                                            {pendingTargets.length}
                                        </span>
                                    </div>

                                    {isLoading ? (
                                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                            {[1, 2].map(i => <div key={i} className="app-card h-40 animate-pulse" />)}
                                        </div>
                                    ) : pendingTargets.length === 0 ? (
                                        <div className="app-card px-6 py-14 text-center">
                                            <p className="text-sm font-medium text-[var(--foreground)]">No active targets</p>
                                            <p className="mt-1 text-xs text-[var(--muted)]">Lock in a target above to start tracking execution.</p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                                            <AnimatePresence>
                                                {pendingTargets.map(target => (
                                                    <motion.div
                                                        key={target._id}
                                                        initial={{ opacity: 0, scale: 0.98 }}
                                                        animate={{ opacity: 1, scale: 1 }}
                                                        exit={{ opacity: 0, scale: 0.96 }}
                                                        className="app-card group relative flex flex-col justify-between p-5"
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(target._id)}
                                                            className="absolute right-3.5 top-3.5 rounded-md p-1 text-[var(--muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                                                            title="Delete target"
                                                            aria-label="Delete target"
                                                        >
                                                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M6 18L18 6M6 6l12 12" />
                                                            </svg>
                                                        </button>

                                                        <div className="mb-5 flex-1 pr-7">
                                                            <h3 className="text-[15px] font-semibold leading-snug text-[var(--foreground)]">
                                                                {target.target}
                                                            </h3>
                                                            <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 px-3.5 py-2.5">
                                                                <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                                                                    Success condition
                                                                </span>
                                                                <p className="text-[13px] leading-relaxed text-[var(--secondary)]">
                                                                    {target.successCondition}
                                                                </p>
                                                            </div>
                                                        </div>

                                                        <div className="flex gap-2 border-t border-[var(--border)] pt-3.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleMarkSuccess(target._id)}
                                                                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] py-2 text-xs font-semibold text-[var(--accent-strong)] transition-colors hover:bg-[var(--accent)] hover:text-white"
                                                            >
                                                                Success
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleMarkFailureClick(target._id)}
                                                                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-red-500/25 bg-[var(--danger-soft)] py-2 text-xs font-semibold text-[var(--danger)] transition-colors hover:bg-[var(--danger)] hover:text-white"
                                                            >
                                                                Failure
                                                            </button>
                                                        </div>
                                                    </motion.div>
                                                ))}
                                            </AnimatePresence>
                                        </div>
                                    )}
                                </div>

                                {/* History */}
                                {historyTargets.length > 0 && (
                                    <div className="space-y-3 border-t border-[var(--border)] pt-6">
                                        <h2 className="text-sm font-semibold text-[var(--foreground)]">History</h2>
                                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                            {historyTargets.map(target => (
                                                <div
                                                    key={target._id}
                                                    className="app-card group relative overflow-hidden p-5"
                                                >
                                                    <div className={`absolute bottom-0 left-0 top-0 w-[3px] ${target.status === 'Success' ? 'bg-[var(--accent)]' : 'bg-[var(--danger)]'}`} />
                                                    <div className="flex items-start justify-between gap-3">
                                                        <h3 className="text-sm font-semibold text-[var(--foreground)]">{target.target}</h3>
                                                        <div className="flex shrink-0 items-center gap-2">
                                                            <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                                                                target.status === 'Success'
                                                                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                                                                    : 'border-red-500/25 bg-[var(--danger-soft)] text-[var(--danger)]'
                                                            }`}>
                                                                {target.status}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDelete(target._id)}
                                                                className="rounded p-0.5 text-[var(--muted)] opacity-0 transition-all hover:text-[var(--danger)] group-hover:opacity-100"
                                                                title="Delete"
                                                                aria-label="Delete"
                                                            >
                                                                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                                                </svg>
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {target.status === 'Failure' && target.failureReason && (
                                                        <p className="mt-2.5 text-xs italic leading-relaxed text-[var(--secondary)]">
                                                            “{target.failureReason}”
                                                        </p>
                                                    )}
                                                    {target.status === 'Success' && (
                                                        <p className="mt-2.5 text-xs leading-relaxed text-[var(--secondary)]">
                                                            {target.successCondition}
                                                        </p>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </motion.div>
                        ) : (
                            <motion.div
                                key="all-sf"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -8 }}
                                transition={{ duration: 0.16 }}
                                className="space-y-4"
                            >
                                <div className="flex items-center justify-between">
                                    <h2 className="text-sm font-semibold text-[var(--foreground)]">Global ranking</h2>
                                    <span className="text-xs text-[var(--muted)]">Sorted by success rate</span>
                                </div>

                                {isLeaderboardLoading ? (
                                    <div className="app-card h-64 animate-pulse" />
                                ) : (
                                    <div className="app-card overflow-hidden">
                                        <div className="hidden items-center justify-between border-b border-[var(--border)] bg-[var(--background)]/40 px-4 py-2.5 text-[11px] font-medium text-[var(--muted)] md:flex">
                                            <span>Builder</span>
                                            <div className="flex items-center gap-6">
                                                <span className="w-16 text-right">Targets</span>
                                                <span className="w-16 text-right">Success</span>
                                                <span className="w-16 text-right">Failure</span>
                                                <span className="w-20 text-right">Rate</span>
                                            </div>
                                        </div>
                                        {leaderboard.map((user, index) => (
                                            <Link
                                                key={user.publicId || user.username}
                                                href={`/sf-tracker/${encodeURIComponent(user.publicId || user.username)}`}
                                                className="group flex flex-col gap-3 border-b border-[var(--border)] px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--surface-2)]/50 md:flex-row md:items-center md:justify-between"
                                            >
                                                <div className="flex min-w-0 items-center gap-3">
                                                    <span className="w-7 shrink-0 font-mono text-xs font-medium text-[var(--muted)] tabular-nums">
                                                        #{index + 1}
                                                    </span>
                                                    {user.image ? (
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        <img src={user.image} alt={user.username} className="h-9 w-9 shrink-0 rounded-full border border-[var(--border)] object-cover" />
                                                    ) : (
                                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-xs font-semibold text-[var(--foreground)]">
                                                            {user.username?.[0]?.toUpperCase() || '?'}
                                                        </div>
                                                    )}
                                                    <span className="truncate text-sm font-medium text-[var(--foreground)] transition-colors group-hover:text-[var(--accent-strong)]">
                                                        {user.username}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-6 pl-10 text-xs tabular-nums md:pl-0">
                                                    <div className="w-16 text-right">
                                                        <p className="text-[10px] text-[var(--muted)] md:hidden">Targets</p>
                                                        <p className="font-mono text-sm font-medium text-[var(--foreground)]">{user.totalTasks}</p>
                                                    </div>
                                                    <div className="w-16 text-right">
                                                        <p className="text-[10px] text-[var(--muted)] md:hidden">Success</p>
                                                        <p className="font-mono text-sm font-medium text-[var(--accent-strong)]">{user.successTasks}</p>
                                                    </div>
                                                    <div className="w-16 text-right">
                                                        <p className="text-[10px] text-[var(--muted)] md:hidden">Failure</p>
                                                        <p className="font-mono text-sm font-medium text-[var(--danger)]">{user.failureTasks}</p>
                                                    </div>
                                                    <div className="w-20 text-right">
                                                        <p className="text-[10px] text-[var(--muted)] md:hidden">Rate</p>
                                                        <p className="font-mono text-sm font-semibold text-[var(--accent-strong)]">
                                                            {Number(user.successRate || 0).toFixed(1)}%
                                                        </p>
                                                    </div>
                                                </div>
                                            </Link>
                                        ))}
                                    </div>
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                {/* Failure Modal */}
                <AnimatePresence>
                    {failureModalOpen && (
                        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 bg-black/60 backdrop-blur-[3px]"
                                onClick={() => setFailureModalOpen(false)}
                            />
                            <motion.div
                                initial={{ opacity: 0, scale: 0.98, y: 10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.98, y: 10 }}
                                transition={{ duration: 0.15 }}
                                className="relative w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-[var(--shadow-lg)]"
                            >
                                <h3 className="text-lg font-semibold text-[var(--foreground)]">Acknowledge failure</h3>
                                <p className="mt-1 text-sm text-[var(--secondary)]">
                                    Why was the success condition missed? Be direct.
                                </p>

                                <textarea
                                    value={failureReason}
                                    onChange={(e) => setFailureReason(e.target.value)}
                                    placeholder="e.g. Got distracted instead of shipping the fix."
                                    className="app-input mt-4 h-28 resize-none"
                                    autoFocus
                                />

                                <div className="mt-5 flex justify-end gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setFailureModalOpen(false)}
                                        className="app-btn-secondary"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        onClick={submitFailure}
                                        disabled={isSubmitting || !failureReason.trim()}
                                        className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[var(--danger)] px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45"
                                    >
                                        {isSubmitting ? 'Logging…' : 'Log failure'}
                                    </button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>
            </main>
        </div>
    );
}
