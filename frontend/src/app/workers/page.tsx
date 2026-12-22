'use client';

import { useState, useEffect, useMemo, useCallback, memo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Sidebar } from '@/components/Sidebar';
import {
    getScoreAtTime,
    getScoreBreakdownAtTime,
    type GithubPointsSnapshot,
    type ChainPointsSnapshot,
    type ScoreTask,
} from '@/lib/score';
import {
    fetchWithCache,
    getCachedData,
    prefetchJson,
} from '@/lib/client-cache';

const DAY_MS = 24 * 60 * 60 * 1000;

interface WorkerStats {
    publicId?: string;
    /** Legacy cached payloads used the email as the id. */
    userId?: string;
    username?: string;
    image?: string;
    totalTasks: number;
    completedTasks: number;
    runningTasks?: number;
    lastActive: string;
    tasks: ScoreTask[];
    gamificationPoints?: number;
    gamificationPointsLastUpdatedAt?: string | null;
    githubPointsHistory?: GithubPointsSnapshot[] | null;
    chainPoints?: number;
    chainPointsHistory?: ChainPointsSnapshot[] | null;
}

interface WorkersApiResponse {
    workers?: WorkerStats[];
    totalSignup?: number;
}

type WorkerFilter = 'all' | 'running' | 'completed';

const FILTERS: Array<{ id: WorkerFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'running', label: 'Running' },
    { id: 'completed', label: 'Completed' },
];

const getPublicId = (worker: WorkerStats) => worker.publicId || worker.userId || 'anonymous';

const getWorkerScore = (worker: WorkerStats, now: number) =>
    getScoreAtTime(
        worker.tasks || [],
        now,
        worker.gamificationPoints || 0,
        worker.gamificationPointsLastUpdatedAt || null,
        worker.githubPointsHistory || null,
        worker.chainPoints || 0,
        worker.chainPointsHistory || null
    );

const getWorkerBreakdown = (worker: WorkerStats, now: number) =>
    getScoreBreakdownAtTime(
        worker.tasks || [],
        now,
        worker.gamificationPoints || 0,
        worker.gamificationPointsLastUpdatedAt || null,
        worker.githubPointsHistory || null,
        worker.chainPoints || 0,
        worker.chainPointsHistory || null
    );

function buildSparkline(worker: WorkerStats): number[] {
    const now = Date.now();
    const points: number[] = [];
    for (let i = 13; i >= 0; i--) {
        points.push(getWorkerScore(worker, now - i * DAY_MS));
    }
    return points;
}

function ScoreSparkline({ points, width = 88, height = 24 }: { points: number[]; width?: number; height?: number }) {
    if (points.length < 2) return null;

    const pad = 2.5;
    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min || 1;
    const path = points
        .map((value, index) => {
            const x = (index / (points.length - 1)) * width;
            const y = height - pad - ((value - min) / range) * (height - pad * 2);
            return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
        })
        .join(' ');
    const positive = points[points.length - 1] >= 0;

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ width, height }}
            className="shrink-0 overflow-visible"
            aria-hidden="true"
        >
            <path
                d={path}
                fill="none"
                stroke={positive ? 'var(--accent)' : 'var(--danger)'}
                strokeWidth={1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

const rankBadgeTone = (rank: number) => {
    if (rank === 1) return 'border-amber-500/35 bg-amber-500/12 text-amber-400';
    if (rank === 2) return 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--foreground)]';
    if (rank === 3) return 'border-orange-500/35 bg-orange-500/12 text-orange-400';
    return 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]';
};

const PodiumCard = memo(function PodiumCard({
    worker,
    rank,
    score,
    breakdown,
}: {
    worker: WorkerStats;
    rank: number;
    score: number;
    breakdown: ReturnType<typeof getWorkerBreakdown>;
}) {
    const publicId = getPublicId(worker);
    const sparkline = buildSparkline(worker);
    const isRunning = (worker.runningTasks || 0) > 0;

    return (
        <Link
            href={`/workers/${encodeURIComponent(publicId)}`}
            prefetch
            className="group block"
            onMouseEnter={() => prefetchJson(`/api/workers/${encodeURIComponent(publicId)}/tasks`, 15000)}
        >
            <motion.div
                whileHover={{ y: -2 }}
                transition={{ duration: 0.15 }}
                className="app-card app-card-interactive flex h-full flex-col justify-between p-5"
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] text-sm font-semibold uppercase text-[var(--foreground)]">
                            {worker.image ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={worker.image} alt="" className="h-full w-full object-cover" />
                            ) : (
                                worker.username?.charAt(0) || publicId.charAt(0)
                            )}
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                                    {worker.username || 'Anonymous'}
                                </p>
                                {isRunning && (
                                    <span
                                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)] animate-pulse-live"
                                        title="Currently running a task"
                                    />
                                )}
                            </div>
                            <p className="truncate text-xs text-[var(--muted)]">@{publicId}</p>
                        </div>
                    </div>
                    <span className={`inline-flex h-6 shrink-0 items-center rounded-md border px-2 font-mono text-[11px] font-semibold tabular-nums ${rankBadgeTone(rank)}`}>
                        #{rank}
                    </span>
                </div>

                <div className="mt-5 flex items-end justify-between gap-3">
                    <div>
                        <p className="text-[11px] font-medium text-[var(--muted)]">Live score</p>
                        <p className={`mt-0.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${score < 0 ? 'text-[var(--danger)]' : 'text-[var(--foreground)]'}`}>
                            {score.toFixed(2)}
                        </p>
                    </div>
                    <ScoreSparkline points={sparkline} width={84} height={26} />
                </div>

                <div className="mt-4 flex items-center gap-4 border-t border-[var(--border)] pt-3 text-[11px] text-[var(--muted)] tabular-nums">
                    <span>
                        <strong className="font-medium text-[var(--secondary)]">{worker.completedTasks}</strong> done
                    </span>
                    <span>
                        <strong className="font-medium text-[var(--secondary)]">{breakdown.githubPoints.toLocaleString()}</strong> GH
                    </span>
                    <span>
                        <strong className="font-medium text-[var(--secondary)]">{breakdown.chainPoints.toLocaleString()}</strong> chain
                    </span>
                </div>
            </motion.div>
        </Link>
    );
});

const WorkerRow = memo(function WorkerRow({
    worker,
    rank,
    currentScore,
    breakdown,
    isCurrentUser,
}: {
    worker: WorkerStats;
    rank: number;
    currentScore: number;
    breakdown: ReturnType<typeof getWorkerBreakdown>;
    isCurrentUser: boolean;
}) {
    const publicId = getPublicId(worker);
    const encodedUserId = encodeURIComponent(publicId);
    const sparkline = buildSparkline(worker);
    const hasPenalty = breakdown.idlePenalty > 0;
    const isRunning = (worker.runningTasks || 0) > 0;

    return (
        <Link
            href={`/workers/${encodedUserId}`}
            prefetch
            onMouseEnter={() => prefetchJson(`/api/workers/${encodedUserId}/tasks`, 15000)}
            className={`group flex flex-col gap-3 border-b border-[var(--border)] px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--surface-2)]/50 md:flex-row md:items-center md:gap-4 ${
                isCurrentUser ? 'bg-[var(--accent-soft)]/50' : ''
            }`}
        >
            <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="w-8 shrink-0 font-mono text-xs font-medium text-[var(--muted)] tabular-nums">
                    #{rank}
                </span>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-xs font-semibold uppercase text-[var(--foreground)]">
                    {worker.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={worker.image} alt="" className="h-full w-full object-cover" />
                    ) : (
                        worker.username?.charAt(0) || publicId.charAt(0)
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <span className="truncate text-[13.5px] font-medium text-[var(--foreground)] group-hover:text-[var(--accent-strong)] transition-colors">
                            {worker.username || 'Anonymous'}
                        </span>
                        {isRunning && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)] animate-pulse-live" title="Running task" />
                        )}
                        {isCurrentUser && (
                            <span className="shrink-0 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-strong)]">
                                You
                            </span>
                        )}
                    </div>
                    <p className="truncate text-xs text-[var(--muted)]">
                        @{publicId}
                        <span className="mx-1.5 text-[var(--border-strong)]">·</span>
                        GH {breakdown.githubPoints.toLocaleString()}
                        <span className="mx-1.5 text-[var(--border-strong)]">·</span>
                        Chain {breakdown.chainPoints.toLocaleString()}
                        {hasPenalty && (
                            <>
                                <span className="mx-1.5 text-[var(--border-strong)]">·</span>
                                <span className="text-[var(--danger)]">−{breakdown.idlePenalty.toFixed(1)} idle</span>
                            </>
                        )}
                    </p>
                </div>
            </div>

            <div className="flex items-center justify-between gap-4 pl-11 md:justify-end md:pl-0">
                <div className="flex items-center gap-5 text-xs tabular-nums">
                    <div className="w-12 text-right">
                        <p className="text-[10px] text-[var(--muted)] md:hidden">Total</p>
                        <p className="font-medium text-[var(--secondary)]">{worker.totalTasks}</p>
                    </div>
                    <div className="w-14 text-right">
                        <p className="text-[10px] text-[var(--muted)] md:hidden">Running</p>
                        <p className={`font-medium ${isRunning ? 'text-[var(--accent-strong)]' : 'text-[var(--muted)]'}`}>
                            {worker.runningTasks || 0}
                        </p>
                    </div>
                    <div className="w-12 text-right">
                        <p className="text-[10px] text-[var(--muted)] md:hidden">Done</p>
                        <p className="font-medium text-[var(--secondary)]">{worker.completedTasks}</p>
                    </div>
                </div>

                <div className="hidden sm:block">
                    <ScoreSparkline points={sparkline} width={72} height={22} />
                </div>

                <div className="w-24 text-right">
                    <p className={`font-mono text-sm font-semibold tabular-nums ${currentScore < 0 ? 'text-[var(--danger)]' : 'text-[var(--foreground)]'}`}>
                        {currentScore.toFixed(2)}
                    </p>
                </div>
            </div>
        </Link>
    );
});

function LiveWorkerList({
    initialWorkers,
    filter,
    query,
    currentUsername,
}: {
    initialWorkers: WorkerStats[];
    filter: WorkerFilter;
    query: string;
    currentUsername?: string;
}) {
    const [currentTime, setCurrentTime] = useState(() => Date.now());

    useEffect(() => {
        const interval = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            setCurrentTime(Date.now());
        }, 10000);
        return () => clearInterval(interval);
    }, []);

    const sortedWorkers = useMemo(() => {
        return initialWorkers
            .map((worker) => ({
                worker,
                score: getWorkerScore(worker, currentTime),
                breakdown: getWorkerBreakdown(worker, currentTime),
            }))
            .sort((a, b) => b.score - a.score);
    }, [initialWorkers, currentTime]);

    const filteredWorkers = useMemo(() => {
        const normalizedQuery = query.trim().toLowerCase();
        return sortedWorkers.filter(({ worker }) => {
            if (normalizedQuery) {
                const haystack = `${worker.username || ''} ${getPublicId(worker)}`.toLowerCase();
                if (!haystack.includes(normalizedQuery)) return false;
            }
            if (filter === 'running') return (worker.runningTasks || 0) > 0;
            if (filter === 'completed') return worker.completedTasks > 0 && (worker.runningTasks || 0) === 0;
            return true;
        });
    }, [filter, query, sortedWorkers]);

    const showPodium = filter === 'all' && !query.trim() && filteredWorkers.length >= 3;
    const listWorkers = showPodium ? filteredWorkers.slice(3) : filteredWorkers;

    if (filteredWorkers.length === 0) {
        return (
            <div className="app-card px-6 py-16 text-center">
                <p className="text-sm font-medium text-[var(--foreground)]">
                    {initialWorkers.length === 0 ? 'No workers yet' : 'No workers match this view'}
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                    {initialWorkers.length === 0
                        ? 'Tasks need to be created before the leaderboard appears.'
                        : 'Try clearing the search or switching the filter.'}
                </p>
                {initialWorkers.length === 0 && (
                    <Link href="/itime" className="app-btn-primary mt-5">
                        Start a task
                    </Link>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-5">
            {showPodium && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {filteredWorkers.slice(0, 3).map(({ worker, score, breakdown }, index) => (
                        <PodiumCard
                            key={getPublicId(worker)}
                            worker={worker}
                            rank={index + 1}
                            score={score}
                            breakdown={breakdown}
                        />
                    ))}
                </div>
            )}

            {listWorkers.length > 0 && (
                <div className="app-card overflow-hidden">
                    <div className="hidden items-center justify-between border-b border-[var(--border)] bg-[var(--background)]/40 px-4 py-2.5 text-[11px] font-medium text-[var(--muted)] md:flex">
                        <div className="flex items-center gap-3">
                            <span className="w-8">Rank</span>
                            <span>Worker</span>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-5">
                                <span className="w-12 text-right">Total</span>
                                <span className="w-14 text-right">Running</span>
                                <span className="w-12 text-right">Done</span>
                            </div>
                            <span className="hidden w-[72px] text-right sm:block">14d</span>
                            <span className="w-24 text-right">Score</span>
                        </div>
                    </div>
                    <div>
                        {listWorkers.map(({ worker, score, breakdown }, index) => (
                            <WorkerRow
                                key={getPublicId(worker)}
                                worker={worker}
                                rank={showPodium ? index + 4 : index + 1}
                                currentScore={score}
                                breakdown={breakdown}
                                isCurrentUser={Boolean(currentUsername) && worker.username === currentUsername}
                            />
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default function WorkersPage() {
    const initialCached = getCachedData<WorkersApiResponse>('/api/workers');
    const initialSettings = getCachedData<{ username?: string }>('/api/user/settings');
    const [workers, setWorkers] = useState<WorkerStats[]>(() => initialCached?.workers || []);
    const [totalSignup, setTotalSignup] = useState<number>(() => initialCached?.totalSignup || 0);
    const [loading, setLoading] = useState<boolean>(() => !initialCached);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<WorkerFilter>('all');
    const [query, setQuery] = useState('');

    const fetchWorkers = useCallback(async (force: boolean = false) => {
        try {
            setError(null);
            const data = await fetchWithCache<WorkersApiResponse>('/api/workers', {
                dedupingIntervalMs: 3000,
                force,
            });
            setWorkers(data.workers || []);
            setTotalSignup(data.totalSignup || 0);
        } catch (err: unknown) {
            console.error('Error fetching workers:', err);
            const message = err instanceof Error ? err.message : 'Error fetching data';
            setError(message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchWorkers();

        const interval = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            fetchWorkers();
        }, 60000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                fetchWorkers();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [fetchWorkers]);

    const totalRunning = useMemo(
        () => workers.reduce((sum, worker) => sum + (worker.runningTasks || 0), 0),
        [workers]
    );

    const totalTracked = useMemo(
        () => workers.reduce((sum, worker) => sum + worker.totalTasks, 0),
        [workers]
    );

    return (
        <div className="app-page">
            <Sidebar />
            <main className="w-full flex-1 px-4 pb-16 pt-20 md:px-8 md:pt-8">
                <div className="mx-auto max-w-6xl space-y-6">
                    {/* Header */}
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="app-kicker mb-1.5">Leaderboard</p>
                            <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-3xl">
                                Workers
                            </h1>
                            <p className="mt-1 text-sm text-[var(--secondary)]">
                                Every task, commit, and chain block in one live score.
                            </p>
                        </div>
                        <Link href="/itime" prefetch className="app-btn-primary self-start sm:self-auto">
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 5v14m-7-7h14" />
                            </svg>
                            Add task
                        </Link>
                    </div>

                    {/* Metrics */}
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        {[
                            { label: 'Workers', value: totalSignup.toLocaleString(), accent: false },
                            { label: 'Running now', value: totalRunning.toLocaleString(), accent: true },
                            { label: 'Tasks tracked', value: totalTracked.toLocaleString(), accent: false },
                            { label: 'Refresh cadence', value: '60s', accent: false },
                        ].map((stat) => (
                            <div key={stat.label} className="app-card px-4 py-3.5">
                                <p className="text-xs font-medium text-[var(--muted)]">{stat.label}</p>
                                <p className={`mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums ${stat.accent ? 'text-[var(--accent-strong)]' : 'text-[var(--foreground)]'}`}>
                                    {stat.value}
                                </p>
                            </div>
                        ))}
                    </div>

                    {/* Controls */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="app-tab-group overflow-x-auto">
                            {FILTERS.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => setFilter(item.id)}
                                    className={`app-tab ${filter === item.id ? 'app-tab-active' : ''}`}
                                >
                                    {item.label}
                                </button>
                            ))}
                        </div>
                        <div className="relative w-full sm:max-w-xs">
                            <svg
                                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
                            </svg>
                            <input
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder="Filter workers…"
                                className="app-input pl-9 py-1.5 text-[13px]"
                                aria-label="Search workers"
                            />
                        </div>
                    </div>

                    {/* Content */}
                    {loading ? (
                        <div className="space-y-3">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                {[1, 2, 3].map((item) => (
                                    <div key={item} className="app-card h-36 animate-pulse" />
                                ))}
                            </div>
                            <div className="app-card h-64 animate-pulse" />
                        </div>
                    ) : error && workers.length === 0 ? (
                        <div className="app-card flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
                            <p className="text-sm font-medium text-[var(--foreground)]">Could not load leaderboard</p>
                            <p className="text-xs text-[var(--muted)]">{error}</p>
                            <button type="button" onClick={() => fetchWorkers(true)} className="app-btn-secondary mt-2">
                                Retry
                            </button>
                        </div>
                    ) : (
                        <LiveWorkerList
                            initialWorkers={workers}
                            filter={filter}
                            query={query}
                            currentUsername={initialSettings?.username}
                        />
                    )}
                </div>
            </main>
        </div>
    );
}
