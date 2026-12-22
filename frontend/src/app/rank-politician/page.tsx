'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { Sidebar } from '@/components/Sidebar';
import { LiquidButton } from '@/components/ui/liquid-glass-button';
import {
    formatRelativeTime,
    partyClass,
    scrapeStatusClass,
    scrapeStatusLabel,
} from '@/lib/rank-politician/ui';
import { RANK_POLITICIAN_SCORE_WINDOW_DAYS } from '@/lib/rank-politician/score';
import {
    fetchWithCache,
    getCachedData,
    getInitialIsLightTheme,
    invalidateCache,
    prefetchJson,
} from '@/lib/client-cache';

function useIsLightTheme() {
    const [isLightTheme, setIsLightTheme] = useState<boolean>(() => getInitialIsLightTheme());

    useEffect(() => {
        const root = document.documentElement;
        const syncTheme = () => setIsLightTheme(root.getAttribute('data-theme') === 'light');

        syncTheme();
        const observer = new MutationObserver(syncTheme);
        observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        return () => observer.disconnect();
    }, []);

    return isLightTheme;
}

function rankBadgeClass(rank: number): string {
    if (rank === 1) return 'border-amber-400/50 bg-amber-400/10 text-amber-300';
    if (rank === 2) return 'border-zinc-300/40 bg-zinc-300/10 text-zinc-300';
    if (rank === 3) return 'border-orange-400/40 bg-orange-400/10 text-orange-300';
    return 'border-white/10 bg-white/5 text-zinc-400';
}

interface PoliticianRow {
    id: string;
    name: string;
    slug: string;
    party: string;
    state: string | null;
    level: 'union' | 'state';
    office: string | null;
    portfolio: string;
    xHandle: string | null;
    xProfileUrl: string | null;
    avatarUrl: string | null;
    lastScrapedAt: string | null;
    lastScrapeStatus: string;
    lastScrapeError?: string | null;
    lastScrapePostCount?: number | null;
    lastScrapeProvider?: string | null;
    stats: {
        netScore: number;
        onPortfolioPct: number;
        postCount: number;
        scoredPostCount?: number;
    };
    rank: number | null;
}

interface LeaderboardMeta {
    totalActive: number;
    unionActive?: number;
    stateActive?: number;
    withXHandle?: number;
    withPosts: number;
    scrapeSuccess: number;
    scrapePartial?: number;
    scrapeError: number;
    scrapeUnavailable?: number;
    neverScraped: number;
    avgOnPortfolioPct: number;
    windowDays?: number;
}

type SortBy = 'onPortfolioPct' | 'netScore';
type ScrapeFilter = 'all' | 'never' | 'success' | 'error' | 'partial' | 'unavailable';
type LevelFilter = 'all' | 'union' | 'state';

const PAGE_SIZE = 50;

function levelBadgeClass(level: string): string {
    return level === 'state'
        ? 'border-violet-500/30 bg-violet-500/10 text-violet-300'
        : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300';
}

export default function RankPoliticianPage() {
    const isLightTheme = useIsLightTheme();
    const { data: session, status: authStatus } = useSession();

    const defaultCacheKey = '/api/rank-politician?sortBy=onPortfolioPct';
    const initialCached = getCachedData<{
        politicians?: PoliticianRow[];
        parties?: string[];
        states?: string[];
        meta?: LeaderboardMeta | null;
    }>(defaultCacheKey);
    const initialSettings = getCachedData<{ isAdmin?: boolean }>('/api/user/settings');
    const initialAdminStatus = getCachedData<{ hasAdmin?: boolean }>('/api/admin/status');

    const [isAdmin, setIsAdmin] = useState<boolean>(() => Boolean(initialSettings?.isAdmin));
    const [hasAdmin, setHasAdmin] = useState<boolean>(() =>
        initialAdminStatus?.hasAdmin !== undefined ? Boolean(initialAdminStatus.hasAdmin) : true
    );
    const [politicians, setPoliticians] = useState<PoliticianRow[]>(() => initialCached?.politicians || []);
    const [meta, setMeta] = useState<LeaderboardMeta | null>(() => initialCached?.meta || null);
    const [parties, setParties] = useState<string[]>(() => initialCached?.parties || []);
    const [states, setStates] = useState<string[]>(() => initialCached?.states || []);
    const [party, setParty] = useState('all');
    const [level, setLevel] = useState<LevelFilter>('all');
    const [stateFilter, setStateFilter] = useState('all');
    const [scrapeStatus, setScrapeStatus] = useState<ScrapeFilter>('all');
    const [sortBy, setSortBy] = useState<SortBy>('onPortfolioPct');
    const [page, setPage] = useState(1);
    const [searchInput, setSearchInput] = useState('');
    const [q, setQ] = useState('');
    const [loading, setLoading] = useState<boolean>(() => !initialCached);
    const [error, setError] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState<'seed' | 'scrape' | 'claim' | null>(null);
    const [actionMessage, setActionMessage] = useState<string | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => setQ(searchInput.trim()), 300);
        return () => clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const statusData = await fetchWithCache<{ hasAdmin?: boolean }>('/api/admin/status', {
                    dedupingIntervalMs: 30000,
                });
                if (!cancelled) setHasAdmin(Boolean(statusData.hasAdmin));
            } catch {
                // keep default
            }

            if (authStatus !== 'authenticated' || !session?.user?.email) {
                if (!cancelled) setIsAdmin(false);
                return;
            }

            try {
                const data = await fetchWithCache<{ isAdmin?: boolean }>('/api/user/settings', {
                    dedupingIntervalMs: 5000,
                });
                if (!cancelled) {
                    setIsAdmin(Boolean(data.isAdmin));
                    if (data.isAdmin) setHasAdmin(true);
                }
            } catch {
                if (!cancelled) setIsAdmin(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [authStatus, session?.user?.email]);

    const fetchLeaderboard = useCallback(async (force: boolean = false) => {
        try {
            setError(null);
            const params = new URLSearchParams({ sortBy });
            if (party !== 'all') params.set('party', party);
            if (level !== 'all') params.set('level', level);
            if (stateFilter !== 'all') params.set('state', stateFilter);
            if (scrapeStatus !== 'all') params.set('scrapeStatus', scrapeStatus);
            if (q) params.set('q', q);

            const url = `/api/rank-politician?${params.toString()}`;
            const cachedForQuery = getCachedData<{
                politicians?: PoliticianRow[];
                parties?: string[];
                states?: string[];
                meta?: LeaderboardMeta | null;
            }>(url);
            if (cachedForQuery && !force) {
                setPoliticians(cachedForQuery.politicians || []);
                setParties(cachedForQuery.parties || []);
                setStates(cachedForQuery.states || []);
                setMeta(cachedForQuery.meta || null);
                setLoading(false);
            }

            const data = await fetchWithCache<{
                politicians?: PoliticianRow[];
                parties?: string[];
                states?: string[];
                meta?: LeaderboardMeta | null;
            }>(url, { dedupingIntervalMs: 5000, force });
            setPoliticians(data.politicians || []);
            setParties(data.parties || []);
            setStates(data.states || []);
            setMeta(data.meta || null);
        } catch (err: unknown) {
            console.error('Error fetching rank-politician:', err);
            const message = err instanceof Error ? err.message : 'Error fetching data';
            setError(message);
        } finally {
            setLoading(false);
        }
    }, [level, party, q, scrapeStatus, sortBy, stateFilter]);

    useEffect(() => {
        const params = new URLSearchParams({ sortBy });
        if (party !== 'all') params.set('party', party);
        if (level !== 'all') params.set('level', level);
        if (stateFilter !== 'all') params.set('state', stateFilter);
        if (scrapeStatus !== 'all') params.set('scrapeStatus', scrapeStatus);
        if (q) params.set('q', q);
        const url = `/api/rank-politician?${params.toString()}`;
        if (!getCachedData(url)) {
            setLoading(true);
        }
        fetchLeaderboard();
    }, [fetchLeaderboard, level, party, q, scrapeStatus, sortBy, stateFilter]);

    useEffect(() => {
        setPage(1);
    }, [level, party, q, scrapeStatus, sortBy, stateFilter]);

    const hasActiveFilters =
        party !== 'all' ||
        level !== 'all' ||
        stateFilter !== 'all' ||
        scrapeStatus !== 'all' ||
        Boolean(q) ||
        sortBy !== 'onPortfolioPct';

    const clearFilters = () => {
        setParty('all');
        setLevel('all');
        setStateFilter('all');
        setScrapeStatus('all');
        setSortBy('onPortfolioPct');
        setSearchInput('');
        setQ('');
    };

    const runAdminAction = async (action: 'seed' | 'scrape' | 'claim') => {
        setActionLoading(action);
        setActionMessage(null);
        try {
            if (action === 'claim') {
                const response = await fetch('/api/admin/claim-first', { method: 'POST' });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(data.error || 'Claim admin failed');
                setIsAdmin(true);
                setHasAdmin(true);
                setActionMessage('You are now the first admin (stored on your User in MongoDB).');
                return;
            }

            const response = await fetch(
                action === 'seed' ? '/api/rank-politician/seed' : '/api/rank-politician/scrape',
                {
                    method: 'POST',
                    headers: action === 'scrape' ? { 'Content-Type': 'application/json' } : undefined,
                    body: action === 'scrape' ? JSON.stringify({ limit: 10 }) : undefined,
                }
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || `${action} failed`);

            if (action === 'seed') {
                setActionMessage(`Seeded ${data.upserted ?? 0} politicians (${data.totalActive ?? 0} active).`);
            } else {
                setActionMessage(
                    `Scrape done: ${data.successCount ?? 0} ok, ${data.errorCount ?? 0} failed, ${data.processed ?? 0} processed.`
                );
            }
            invalidateCache('/api/rank-politician');
            await fetchLeaderboard(true);
        } catch (err: any) {
            setActionMessage(err.message || `${action} failed`);
        } finally {
            setActionLoading(null);
        }
    };

    const emptyHint = useMemo(() => {
        if ((meta?.totalActive || 0) === 0) {
            return 'No politicians in the database yet. Seed the politician list to begin.';
        }
        if (hasActiveFilters) {
            return 'No politicians match these filters. Clear filters to see the full list.';
        }
        return 'No politicians to show.';
    }, [hasActiveFilters, meta?.totalActive]);

    const totalPages = Math.max(1, Math.ceil(politicians.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const visiblePoliticians = politicians.slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE
    );

    const muted = 'text-[var(--secondary)]';
    const heading = 'text-[var(--foreground)]';
    const panel = 'app-card';

    return (
        <div className="app-page">
            <Sidebar />
            <main className="w-full flex-1 px-4 pb-20 pt-20 md:px-8 md:pt-8">
                <div className="mx-auto max-w-6xl space-y-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="max-w-2xl space-y-1.5">
                            <p className="app-kicker">Explore</p>
                            <h1 className={`text-2xl font-semibold tracking-tight md:text-3xl ${heading}`}>
                                Rank Politician
                            </h1>
                            <p className={`text-sm leading-relaxed ${muted}`}>
                                Union Cabinet and state/UT council ministers, ranked by how focused
                                their public posts are on assigned portfolios over the last{' '}
                                {RANK_POLITICIAN_SCORE_WINDOW_DAYS} days.
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {authStatus === 'authenticated' && !isAdmin && !hasAdmin && (
                                <button
                                    type="button"
                                    className="app-btn-primary"
                                    disabled={actionLoading !== null}
                                    onClick={() => runAdminAction('claim')}
                                >
                                    {actionLoading === 'claim' ? 'Claiming…' : 'Claim first admin'}
                                </button>
                            )}
                            {isAdmin && (
                                <>
                                    <button
                                        type="button"
                                        className="app-btn-secondary"
                                        disabled={actionLoading !== null}
                                        onClick={() => runAdminAction('seed')}
                                    >
                                        {actionLoading === 'seed' ? 'Seeding…' : 'Seed list'}
                                    </button>
                                    <button
                                        type="button"
                                        className="app-btn-primary"
                                        disabled={actionLoading !== null}
                                        onClick={() => runAdminAction('scrape')}
                                    >
                                        {actionLoading === 'scrape' ? 'Scraping…' : 'Scrape batch'}
                                    </button>
                                </>
                            )}
                        </div>
                    </div>

                    {actionMessage && (
                        <div className={`${panel} px-4 py-3 text-sm text-[var(--secondary)]`}>
                            {actionMessage}
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        <div className={`${panel} px-4 py-3.5`}>
                            <h3 className="text-xs font-medium text-[var(--muted)]">Active</h3>
                            <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${heading}`}>
                                {meta?.totalActive ?? politicians.length}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                                {meta?.unionActive ?? 0} Union · {meta?.stateActive ?? 0} State
                            </p>
                        </div>
                        <div className={`${panel} px-4 py-3.5`}>
                            <h3 className="text-xs font-medium text-[var(--muted)]">With posts</h3>
                            <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${heading}`}>{meta?.withPosts ?? 0}</p>
                            <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                                {meta?.withXHandle ?? 0} have X accounts
                            </p>
                        </div>
                        <div className={`${panel} px-4 py-3.5`}>
                            <h3 className="text-xs font-medium text-[var(--muted)]">Avg on-portfolio</h3>
                            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-strong)]">
                                {(meta?.avgOnPortfolioPct ?? 0).toFixed(1)}%
                            </p>
                        </div>
                        <div className={`${panel} px-4 py-3.5`}>
                            <h3 className="text-xs font-medium text-[var(--muted)]">Scrape health</h3>
                            <p className={`mt-1.5 text-xs font-medium leading-relaxed tabular-nums ${heading}`}>
                                {meta?.scrapeSuccess ?? 0} ok · {meta?.scrapePartial ?? 0} partial ·{' '}
                                {meta?.scrapeError ?? 0} fail · {meta?.scrapeUnavailable ?? 0} no X ·{' '}
                                {meta?.neverScraped ?? 0} pending
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                            <input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search name, portfolio, office, state…"
                                className="app-input flex-1 min-w-[220px]"
                            />
                            <select
                                value={level}
                                onChange={(e) => setLevel(e.target.value as LevelFilter)}
                                className="app-input sm:w-auto"
                            >
                                <option value="all">All levels</option>
                                <option value="union">Union Cabinet</option>
                                <option value="state">State Governments</option>
                            </select>
                            <select
                                value={stateFilter}
                                onChange={(e) => setStateFilter(e.target.value)}
                                className="rounded-xl bg-black border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
                            >
                                <option value="all">All states/UTs</option>
                                {states.map((s) => (
                                    <option key={s} value={s}>
                                        {s}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={party}
                                onChange={(e) => setParty(e.target.value)}
                                className="rounded-xl bg-black border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
                            >
                                <option value="all">All parties</option>
                                {parties.map((p) => (
                                    <option key={p} value={p}>
                                        {p}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={scrapeStatus}
                                onChange={(e) => setScrapeStatus(e.target.value as ScrapeFilter)}
                                className="rounded-xl bg-black border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
                            >
                                <option value="all">All scrape states</option>
                                <option value="success">Scraped</option>
                                <option value="partial">Partial</option>
                                <option value="error">Failed</option>
                                <option value="never">Not scraped</option>
                                <option value="unavailable">No X account</option>
                            </select>
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value as SortBy)}
                                className="rounded-xl bg-black border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
                            >
                                <option value="onPortfolioPct">Sort: % on-portfolio (default)</option>
                                <option value="netScore">Sort: net score</option>
                            </select>
                        </div>
                        {hasActiveFilters && (
                            <button
                                onClick={clearFilters}
                                className={`text-left text-sm underline underline-offset-2 w-fit ${muted} hover:text-white`}
                            >
                                Clear filters
                            </button>
                        )}
                    </div>

                    <div>
                        {loading ? (
                            <div className="flex py-12 items-center justify-center w-full max-w-4xl">
                                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-white/50" />
                            </div>
                        ) : error ? (
                            <div className={`flex flex-col py-12 items-center justify-center gap-4 w-full max-w-4xl ${panel}`}>
                                <p className="text-white">Couldn&apos;t load rankings.</p>
                                <p className={`text-sm ${muted}`}>{error}</p>
                                <LiquidButton onClick={() => fetchLeaderboard(true)} className="px-4 py-2 text-white">
                                    Retry
                                </LiquidButton>
                            </div>
                        ) : politicians.length === 0 ? (
                            <div className={`${panel} p-8 max-w-4xl space-y-4`}>
                                <p className={`text-lg font-medium ${heading}`}>Nothing here yet</p>
                                <p className={`text-sm ${muted}`}>{emptyHint}</p>
                                {isAdmin && (meta?.totalActive || 0) === 0 && (
                                    <LiquidButton
                                        className="text-white"
                                        disabled={actionLoading !== null}
                                        onClick={() => runAdminAction('seed')}
                                    >
                                        {actionLoading === 'seed' ? 'Seeding…' : 'Seed politicians'}
                                    </LiquidButton>
                                )}
                                {hasActiveFilters && (
                                    <button
                                        onClick={clearFilters}
                                        className={`text-sm underline underline-offset-2 ${muted} hover:text-white`}
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col gap-4 max-w-4xl">
                                <p className={`text-sm ${muted}`}>
                                    Showing {(currentPage - 1) * PAGE_SIZE + 1}–
                                    {Math.min(currentPage * PAGE_SIZE, politicians.length)} of{' '}
                                    {politicians.length} politician{politicians.length === 1 ? '' : 's'}
                                </p>
                                {visiblePoliticians.map((politician) => {
                                    const pct = politician.stats?.onPortfolioPct ?? 0;
                                    const net = politician.stats?.netScore ?? 0;
                                    const scorePositive = net >= 0;

                                    return (
                                        <Link
                                            href={`/rank-politician/${encodeURIComponent(politician.slug)}`}
                                            prefetch={true}
                                            onMouseEnter={() =>
                                                prefetchJson(`/api/rank-politician/${encodeURIComponent(politician.slug)}`, 15000)
                                            }
                                            key={politician.id}
                                        >
                                            <motion.div
                                                whileHover={{ y: -4, scale: 1.01 }}
                                                whileTap={{ scale: 0.98 }}
                                                className={`${panel} p-4 flex flex-col md:flex-row md:items-center gap-4 hover:border-zinc-700 transition-colors cursor-pointer group w-full`}
                                            >
                                                <div className="flex items-center gap-4 flex-1 min-w-0 md:max-w-[360px]">
                                                    <div className={`flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-lg border text-sm font-bold ${rankBadgeClass(politician.rank || 0)}`}>
                                                        {politician.rank ? `#${politician.rank}` : '—'}
                                                    </div>
                                                    <div className="w-12 h-12 rounded-full bg-white/10 flex shrink-0 items-center justify-center text-white font-bold text-xl uppercase ring-1 ring-white/20 overflow-hidden">
                                                        {politician.avatarUrl ? (
                                                            <img
                                                                src={politician.avatarUrl}
                                                                alt=""
                                                                className="w-full h-full object-cover"
                                                            />
                                                        ) : (
                                                            politician.name.charAt(0)
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0 overflow-hidden">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <h3 className={`text-lg font-medium truncate ${isLightTheme ? 'text-zinc-900' : 'text-zinc-200'}`}>
                                                                {politician.name}
                                                            </h3>
                                                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${partyClass(politician.party)}`}>
                                                                {politician.party}
                                                            </span>
                                                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${levelBadgeClass(politician.level)}`}>
                                                                {politician.level === 'state' ? 'State' : 'Union'}
                                                            </span>
                                                            <span
                                                                className={`shrink-0 text-[10px] uppercase tracking-wide px-2 py-0.5 rounded border ${scrapeStatusClass(politician.lastScrapeStatus)}`}
                                                            >
                                                                {scrapeStatusLabel(politician.lastScrapeStatus)}
                                                            </span>
                                                        </div>
                                                        <p className={`text-sm font-medium truncate mt-0.5 ${heading}`}>
                                                            {politician.office ? `${politician.office} · ` : ''}
                                                            {politician.portfolio}
                                                        </p>
                                                        <p className={`text-xs truncate mt-0.5 ${muted}`}>
                                                            {politician.party}
                                                            {politician.state ? ` · ${politician.state}` : ''}
                                                            {politician.xHandle ? (
                                                                <>
                                                                    {' · '}@{politician.xHandle}
                                                                    {' · '}
                                                                    {formatRelativeTime(politician.lastScrapedAt)}
                                                                    {typeof politician.lastScrapePostCount === 'number'
                                                                        ? ` · ${politician.lastScrapePostCount} posts last scrape`
                                                                        : ''}
                                                                </>
                                                            ) : (
                                                                ' · No public X handle'
                                                            )}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex flex-row flex-wrap justify-end gap-3 mt-auto md:ml-auto">
                                                    <div className="bg-black rounded-xl px-4 py-2 border border-white/10 flex flex-col justify-center min-w-[90px] flex-1 md:flex-none">
                                                        <span className={`block text-[10px] uppercase tracking-wider font-semibold mb-0.5 ${muted}`}>
                                                            Posts
                                                        </span>
                                                        <span className={`block text-2xl font-bold leading-none ${heading}`}>
                                                            {politician.stats?.postCount ?? 0}
                                                        </span>
                                                    </div>
                                                    <div className="bg-black rounded-xl px-4 py-2 border border-white/10 flex flex-col justify-center min-w-[110px] flex-1 md:flex-none">
                                                        <span className={`block text-[10px] uppercase tracking-wider font-semibold mb-0.5 ${muted}`}>
                                                            On-portfolio
                                                        </span>
                                                        <span className={`block text-2xl font-bold leading-none ${heading}`}>
                                                            {pct.toFixed(1)}%
                                                        </span>
                                                        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
                                                            <div
                                                                className="h-full rounded-full bg-emerald-500 transition-[width] duration-500"
                                                                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                    <div
                                                        className={`bg-black rounded-xl px-4 py-2 border flex flex-col justify-center min-w-[110px] flex-1 md:flex-none ${
                                                            scorePositive
                                                                ? 'border-[#4CAF50]/30'
                                                                : 'border-red-500/30'
                                                        }`}
                                                    >
                                                        <span
                                                            className={`block text-[10px] uppercase tracking-wider font-bold mb-0.5 ${
                                                                scorePositive ? 'text-[#4CAF50]' : 'text-red-400'
                                                            }`}
                                                        >
                                                            Net score
                                                        </span>
                                                        <span
                                                            className={`block text-2xl font-bold leading-none font-mono tracking-tight ${
                                                                scorePositive ? 'text-white' : 'text-red-400'
                                                            }`}
                                                        >
                                                            {net > 0 ? `+${net}` : net}
                                                        </span>
                                                    </div>
                                                </div>
                                            </motion.div>
                                        </Link>
                                    );
                                })}
                                {totalPages > 1 && (
                                    <div className="flex items-center justify-between gap-3 pt-2">
                                        <button
                                            type="button"
                                            disabled={currentPage === 1}
                                            onClick={() => setPage((value) => Math.max(1, value - 1))}
                                            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            Previous
                                        </button>
                                        <span className={`text-sm ${muted}`}>
                                            Page {currentPage} of {totalPages}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={currentPage === totalPages}
                                            onClick={() =>
                                                setPage((value) => Math.min(totalPages, value + 1))
                                            }
                                            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            Next
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
