'use client';

import { useState, useEffect, useCallback } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { useSession, signIn } from 'next-auth/react';
import { motion } from 'framer-motion';
import { fetchWithCache, getCachedData, invalidateCache, setCachedData } from '@/lib/client-cache';

interface SettingsResponse {
    username?: string;
    totalScore?: number;
    baseScore?: number;
    idlePenalty?: number;
    points?: number;
    chainPoints?: number;
    githubUsername?: string | null;
    githubConnectedAt?: string | null;
    githubCommitsTotal?: number;
    githubSyncError?: string | null;
    githubSyncRetryAt?: string | null;
    githubOAuthConfigured?: boolean;
    lastGithubSyncAt?: string | null;
    widgetConnected?: boolean;
    widgetTokenPrefix?: string | null;
    allTasksHidden?: boolean;
}

export default function SettingsPage() {
    const { data: session, status } = useSession();
    const initialCached = getCachedData<SettingsResponse>('/api/user/settings');
    const [username, setUsername] = useState<string>(() => initialCached?.username || '');
    const [totalScore, setTotalScore] = useState<number>(() => initialCached?.totalScore || 0);
    const [baseScore, setBaseScore] = useState<number>(() => initialCached?.baseScore || 0);
    const [idlePenalty, setIdlePenalty] = useState<number>(() => initialCached?.idlePenalty || 0);
    const [githubPoints, setGithubPoints] = useState<number>(() => initialCached?.points || 0);
    const [chainPoints, setChainPoints] = useState<number>(() => initialCached?.chainPoints || 0);
    const [githubUsername, setGithubUsername] = useState<string | null>(() => initialCached?.githubUsername || null);
    const [githubConnectedAt, setGithubConnectedAt] = useState<string | null>(() => initialCached?.githubConnectedAt || null);
    const [githubCommitsTotal, setGithubCommitsTotal] = useState<number>(() => initialCached?.githubCommitsTotal || 0);
    const [loading, setLoading] = useState<boolean>(() => !initialCached);
    const [saving, setSaving] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });
    const [lastGithubSyncAt, setLastGithubSyncAt] = useState<string | null>(() => initialCached?.lastGithubSyncAt || null);
    const [githubSyncError, setGithubSyncError] = useState<string | null>(() => initialCached?.githubSyncError || null);
    const [githubSyncRetryAt, setGithubSyncRetryAt] = useState<string | null>(() => initialCached?.githubSyncRetryAt || null);
    const [githubOAuthConfigured, setGithubOAuthConfigured] = useState<boolean>(() => initialCached?.githubOAuthConfigured !== false);
    const [widgetConnected, setWidgetConnected] = useState<boolean>(() => Boolean(initialCached?.widgetConnected));
    const [widgetTokenPrefix, setWidgetTokenPrefix] = useState<string | null>(() => initialCached?.widgetTokenPrefix || null);
    const [widgetToken, setWidgetToken] = useState<string | null>(null);
    const [widgetBusy, setWidgetBusy] = useState(false);
    const [widgetCopied, setWidgetCopied] = useState(false);
    const [allTasksHidden, setAllTasksHidden] = useState<boolean>(() => Boolean(initialCached?.allTasksHidden));
    const [tasksVisibilityBusy, setTasksVisibilityBusy] = useState(false);
    const [isRulesOpen, setIsRulesOpen] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const error = params.get('githubError');
        if (!error) return;

        const messages: Record<string, string> = {
            'link-expired': 'GitHub connection expired before it completed. Please try connecting again.',
            'link-unavailable': 'Could not verify the GitHub connection. Please try again.',
        };
        setMessage({ type: 'error', text: messages[error] || 'GitHub connection failed. Please try again.' });

        params.delete('githubError');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
    }, []);

    const fetchSettings = useCallback(async (force: boolean = false) => {
        try {
            const data = await fetchWithCache<SettingsResponse>('/api/user/settings', {
                dedupingIntervalMs: 5000,
                force,
            });
            if (data.username) {
                setUsername(data.username);
            }
            if (data.totalScore !== undefined) {
                setTotalScore(data.totalScore);
            }
            if (data.baseScore !== undefined) {
                setBaseScore(data.baseScore);
            }
            if (data.idlePenalty !== undefined) {
                setIdlePenalty(data.idlePenalty);
            }
            if (data.points !== undefined) {
                setGithubPoints(data.points);
            }
            if (data.chainPoints !== undefined) {
                setChainPoints(data.chainPoints);
            }
            if (data.githubUsername) {
                setGithubUsername(data.githubUsername);
            } else {
                setGithubUsername(null);
            }
            setGithubConnectedAt(data.githubConnectedAt || null);
            setGithubCommitsTotal(data.githubCommitsTotal || 0);
            setLastGithubSyncAt(data.lastGithubSyncAt || null);
            setGithubSyncError(data.githubSyncError || null);
            setGithubSyncRetryAt(data.githubSyncRetryAt || null);
            setGithubOAuthConfigured(data.githubOAuthConfigured !== false);
            setWidgetConnected(Boolean(data.widgetConnected));
            setWidgetTokenPrefix(data.widgetTokenPrefix || null);
            setAllTasksHidden(Boolean(data.allTasksHidden));
        } catch (err) {
            console.error('Error fetching settings:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (status === 'unauthenticated') {
            setUsername('');
            setTotalScore(0);
            setBaseScore(0);
            setIdlePenalty(0);
            setGithubPoints(0);
            setChainPoints(0);
            setGithubUsername(null);
            setLastGithubSyncAt(null);
            setGithubSyncError(null);
            setGithubSyncRetryAt(null);
            setWidgetConnected(false);
            setWidgetTokenPrefix(null);
            setWidgetToken(null);
            setAllTasksHidden(false);
            setLoading(false);
            return;
        }
        fetchSettings();
    }, [fetchSettings, status]);

    useEffect(() => {
        if (!session) return;

        const interval = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            fetchSettings();
        }, 60000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                fetchSettings();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [fetchSettings, session]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setMessage({ type: '', text: '' });

        try {
            const res = await fetch('/api/user/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username }),
            });

            const data = await res.json();

            if (res.ok) {
                setCachedData<SettingsResponse>('/api/user/settings', (prev) => ({
                    ...(prev || {}),
                    username: data.username || username,
                }));
                setMessage({ type: 'success', text: 'Username updated successfully!' });
            } else {
                setMessage({ type: 'error', text: data.error || 'Failed to update username' });
            }
        } catch {
            setMessage({ type: 'error', text: 'An error occurred. Please try again.' });
        } finally {
            setSaving(false);
        }
    };

    const handleDisconnectGithub = async () => {
        setSyncing(true); // Reuse syncing state for loading indicator
        setMessage({ type: '', text: '' });
        try {
            const res = await fetch('/api/user/disconnect-github', { method: 'POST' });
            if (res.ok) {
                setGithubUsername(null);
                setGithubConnectedAt(null);
                setGithubCommitsTotal(0);
                setLastGithubSyncAt(null);
                setGithubSyncError(null);
                setGithubSyncRetryAt(null);
                await fetchSettings(true);
                setMessage({ type: 'success', text: 'GitHub disconnected successfully.' });
            } else {
                setMessage({ type: 'error', text: 'Failed to disconnect GitHub.' });
            }
        } catch {
            setMessage({ type: 'error', text: 'Error disconnecting GitHub.' });
        } finally {
            setSyncing(false);
        }
    };

    const handleSyncGithub = async () => {
        setSyncing(true);
        setMessage({ type: '', text: '' });
        try {
            const res = await fetch('/api/user/sync-github', { method: 'POST' });
            const data = await res.json();
            
            if (res.ok) {
                setLastGithubSyncAt(data.lastGithubSyncAt || new Date().toISOString());
                setGithubSyncError(null);
                setGithubSyncRetryAt(null);
                if (typeof data.githubCommitsTotal === 'number') {
                    setGithubCommitsTotal(data.githubCommitsTotal);
                }
                await fetchSettings(true);
                setMessage({
                    type: 'success',
                    text: data.skipped
                        ? (data.message || 'GitHub was synced recently; no new data yet.')
                        : `Sync complete! Earned ${data.pointsEarned} GitHub points.`,
                });
            } else {
                setGithubSyncError(data.error || 'Failed to sync GitHub');
                setMessage({ type: 'error', text: data.error || 'Failed to sync GitHub' });
            }
        } catch {
            setMessage({ type: 'error', text: 'Error syncing GitHub data.' });
        } finally {
            setSyncing(false);
        }
    };

    const handleConnectGithub = async () => {
        // Ask the server to set a short-lived signed link cookie so NextAuth
        // merges GitHub onto this account instead of replacing the session.
        // Never start OAuth if that cookie could not be minted.
        setMessage({ type: '', text: '' });
        try {
            const res = await fetch('/api/user/link-github-init', { method: 'POST' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setMessage({
                    type: 'error',
                    text: data.error || 'Could not start GitHub connection. Please try again.',
                });
                return;
            }
            await signIn('github');
        } catch {
            setMessage({ type: 'error', text: 'Could not start GitHub connection. Please try again.' });
        }
    };

    const rememberWidget = (connected: boolean, prefix: string | null) => {
        setWidgetConnected(connected);
        setWidgetTokenPrefix(prefix);
        const cached = getCachedData<SettingsResponse>('/api/user/settings');
        if (cached) {
            setCachedData('/api/user/settings', {
                ...cached,
                widgetConnected: connected,
                widgetTokenPrefix: prefix,
            });
        }
    };

    const handleCreateWidgetKey = async () => {
        setWidgetBusy(true);
        setWidgetCopied(false);
        setMessage({ type: '', text: '' });
        try {
            const res = await fetch('/api/widget/token', { method: 'POST' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.token) {
                setMessage({ type: 'error', text: data.error || 'Could not create a widget key.' });
                return;
            }
            setWidgetToken(data.token);
            rememberWidget(true, data.prefix || null);
        } catch {
            setMessage({ type: 'error', text: 'Could not create a widget key.' });
        } finally {
            setWidgetBusy(false);
        }
    };

    const handleCopyWidgetKey = async () => {
        if (!widgetToken) return;
        try {
            await navigator.clipboard.writeText(widgetToken);
            setWidgetCopied(true);
        } catch {
            setMessage({ type: 'error', text: 'Copy the key manually. Clipboard access was blocked.' });
        }
    };

    const handleDisconnectWidget = async () => {
        setWidgetBusy(true);
        setMessage({ type: '', text: '' });
        try {
            const res = await fetch('/api/widget/token', { method: 'DELETE' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setMessage({ type: 'error', text: data.error || 'Could not disconnect the widgets.' });
                return;
            }
            setWidgetToken(null);
            setWidgetCopied(false);
            rememberWidget(false, null);
        } catch {
            setMessage({ type: 'error', text: 'Could not disconnect the widgets.' });
        } finally {
            setWidgetBusy(false);
        }
    };

    const handleTaskVisibility = async () => {
        if (!session) {
            setMessage({ type: 'error', text: 'Sign in to hide or show your tasks.' });
            return;
        }
        const hidden = !allTasksHidden;
        setTasksVisibilityBusy(true);
        setMessage({ type: '', text: '' });
        try {
            const res = await fetch('/api/itime/visibility', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hidden }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setMessage({ type: 'error', text: data.error || 'Could not update your tasks.' });
                return;
            }
            const nextHidden = Boolean(data.allTasksHidden);
            setAllTasksHidden(nextHidden);
            const cached = getCachedData<SettingsResponse>('/api/user/settings');
            if (cached) {
                setCachedData('/api/user/settings', { ...cached, allTasksHidden: nextHidden });
            }
            invalidateCache('/api/itime');
            invalidateCache('/api/workers');
            setMessage({
                type: 'success',
                text: nextHidden
                    ? 'All tasks are hidden. You still see them on iTime.'
                    : 'All tasks are visible again.',
            });
        } catch {
            setMessage({ type: 'error', text: 'Could not update your tasks.' });
        } finally {
            setTasksVisibilityBusy(false);
        }
    };

    return (
        <div className="app-page">
            <Sidebar />
            <main className="w-full flex-1 px-4 pb-20 pt-20 md:px-8 md:pt-8">
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className="mx-auto max-w-4xl space-y-6"
                >
                    <div>
                        <p className="app-kicker mb-1.5">Account</p>
                        <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-3xl">
                            Settings
                        </h1>
                        <p className="mt-1 text-sm text-[var(--secondary)]">
                            Manage your profile, integrations, privacy, and widget keys.
                        </p>
                    </div>

                    {/* Profile Section */}
                    <section className="app-card p-6 space-y-4">
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--foreground)]">Profile information</h2>
                            <p className="mt-0.5 text-xs text-[var(--muted)]">How your account appears on the leaderboard and chains.</p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--secondary)]">Email address</label>
                                <div className="cursor-not-allowed rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--muted)]">
                                    {session?.user?.email || '—'}
                                </div>
                                <p className="mt-1 text-[11px] text-[var(--muted)]">Email cannot be changed.</p>
                            </div>

                            <form onSubmit={handleSave} className="space-y-2">
                                <label htmlFor="username" className="block text-xs font-medium text-[var(--secondary)]">Username</label>
                                <div className="flex gap-2">
                                    <input
                                        id="username"
                                        type="text"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        placeholder="Choose a unique username"
                                        className="app-input flex-1"
                                        minLength={3}
                                        required
                                    />
                                    <button
                                        type="submit"
                                        disabled={saving || loading}
                                        className="app-btn-primary shrink-0"
                                    >
                                        {saving ? 'Saving…' : 'Save'}
                                    </button>
                                </div>
                                <p className="text-[11px] text-[var(--muted)]">Letters, numbers, and underscores only.</p>
                            </form>
                        </div>

                        {message.text && (
                            <div className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                                message.type === 'success'
                                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                                    : 'border-red-500/30 bg-[var(--danger-soft)] text-[var(--danger)]'
                            }`}>
                                {message.text}
                            </div>
                        )}
                    </section>

                    {/* Score & GitHub */}
                    <section className="app-card p-6 space-y-5">
                        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end">
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--foreground)]">Live score summary</h2>
                                <p className="mt-1 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[var(--foreground)]">
                                    <span className={totalScore < 0 ? 'text-[var(--danger)]' : 'text-[var(--accent-strong)]'}>
                                        {totalScore.toFixed(2)}
                                    </span>{' '}
                                    <span className="font-sans text-xs font-normal text-[var(--muted)]">pts</span>
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-4 text-xs text-[var(--muted)] tabular-nums">
                                <span>Task <strong className="font-medium text-[var(--foreground)]">{baseScore.toFixed(2)}</strong></span>
                                <span>GitHub <strong className="font-medium text-[var(--foreground)]">{githubPoints.toLocaleString()}</strong></span>
                                <span>Chain <strong className="font-medium text-[var(--foreground)]">{chainPoints.toLocaleString()}</strong></span>
                                <span className={idlePenalty > 0 ? 'text-[var(--danger)]' : ''}>
                                    Idle <strong>−{idlePenalty.toFixed(2)}</strong>
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                            <div className="max-w-xl">
                                <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--foreground)]">
                                    <svg className="h-4 w-4 text-[var(--secondary)]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                        <path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" />
                                    </svg>
                                    GitHub integration
                                </h3>
                                <p className="mt-1 text-xs text-[var(--secondary)]">
                                    {githubUsername
                                        ? `Connected as @${githubUsername} · ${githubCommitsTotal.toLocaleString()} commits synced`
                                        : 'Connect GitHub to earn +10 points for every commit.'}
                                </p>
                                {githubUsername && githubConnectedAt && (
                                    <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
                                        Points count from {new Date(githubConnectedAt).toLocaleString()}. Includes private contributions when enabled on your GitHub profile. Auto-syncs while open
                                        {lastGithubSyncAt ? ` (last sync ${new Date(lastGithubSyncAt).toLocaleString()})` : ''}.
                                    </p>
                                )}
                                {githubSyncError && (
                                    <p className="mt-1.5 text-xs text-[var(--warning)]">
                                        {githubSyncError}
                                        {githubSyncRetryAt ? ` Next retry: ${new Date(githubSyncRetryAt).toLocaleTimeString()}.` : ''}
                                    </p>
                                )}
                                {!githubOAuthConfigured && (
                                    <p className="mt-1.5 text-xs text-[var(--warning)]">
                                        GitHub sign-in is not configured on this deployment.
                                    </p>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {githubUsername ? (
                                    <>
                                        <button type="button" onClick={handleSyncGithub} disabled={syncing} className="app-btn-secondary">
                                            {syncing ? 'Syncing…' : 'Sync now'}
                                        </button>
                                        {githubSyncError && (
                                            <button type="button" onClick={handleConnectGithub} disabled={syncing} className="app-btn-secondary">
                                                Reconnect
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleDisconnectGithub}
                                            disabled={syncing}
                                            className="cursor-pointer rounded-lg border border-red-500/25 bg-[var(--danger-soft)] px-3.5 py-2 text-xs font-medium text-[var(--danger)] transition-opacity hover:opacity-85 disabled:opacity-45"
                                        >
                                            Disconnect
                                        </button>
                                    </>
                                ) : githubOAuthConfigured ? (
                                    <button type="button" onClick={handleConnectGithub} className="app-btn-primary">
                                        Connect GitHub
                                    </button>
                                ) : null}
                            </div>
                        </div>
                    </section>

                    {/* Privacy */}
                    <section className="app-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
                        <div className="max-w-xl">
                            <h2 className="text-sm font-semibold text-[var(--foreground)]">Task visibility</h2>
                            <p className="mt-1 text-xs leading-relaxed text-[var(--secondary)]">
                                Hide every task other people can see. You still see them on iTime.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={handleTaskVisibility}
                            disabled={tasksVisibilityBusy}
                            className="app-btn-secondary shrink-0"
                        >
                            {tasksVisibilityBusy ? 'Working…' : allTasksHidden ? 'Show all tasks' : 'Hide all tasks'}
                        </button>
                    </section>

                    {/* Widgets */}
                    <section className="app-card space-y-4 p-6">
                        <div>
                            <h2 className="text-sm font-semibold text-[var(--foreground)]">Android &amp; Mac widgets</h2>
                            <p className="mt-1 text-xs leading-relaxed text-[var(--secondary)]">
                                Create a key while signed in and paste it into the Android widget or Mac app to display your live score and active task.
                            </p>
                        </div>

                        {widgetToken ? (
                            <div className="space-y-2.5">
                                <code className="block overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 font-mono text-xs text-[var(--accent-strong)]">
                                    {widgetToken}
                                </code>
                                <button type="button" onClick={handleCopyWidgetKey} className="app-btn-primary">
                                    {widgetCopied ? 'Copied' : 'Copy key'}
                                </button>
                            </div>
                        ) : widgetConnected ? (
                            <p className="text-xs text-[var(--secondary)]">
                                A key is connected{widgetTokenPrefix ? ` (${widgetTokenPrefix})` : ''}.
                            </p>
                        ) : (
                            <p className="text-xs text-[var(--muted)]">No widget key yet.</p>
                        )}

                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={handleCreateWidgetKey}
                                disabled={widgetBusy}
                                className="app-btn-secondary"
                            >
                                {widgetBusy ? 'Working…' : widgetConnected ? 'Create new key' : 'Create key'}
                            </button>
                            {widgetConnected && (
                                <button
                                    type="button"
                                    onClick={handleDisconnectWidget}
                                    disabled={widgetBusy}
                                    className="cursor-pointer rounded-lg border border-red-500/25 bg-[var(--danger-soft)] px-3.5 py-2 text-xs font-medium text-[var(--danger)] transition-opacity hover:opacity-85 disabled:opacity-45"
                                >
                                    Disconnect
                                </button>
                            )}
                        </div>
                    </section>

                    {/* Scoring Rules Accordion */}
                    <section className="app-card overflow-hidden">
                        <button
                            type="button"
                            onClick={() => setIsRulesOpen((prev) => !prev)}
                            className="flex w-full cursor-pointer items-center justify-between px-6 py-4 text-left transition-colors hover:bg-[var(--surface-2)]/50"
                        >
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--foreground)]">Rules &amp; formulas</h2>
                                <p className="mt-0.5 text-xs text-[var(--muted)]">How score, idle penalty, and bonuses are calculated.</p>
                            </div>
                            <svg
                                className={`h-4 w-4 text-[var(--muted)] transition-transform ${isRulesOpen ? 'rotate-180' : ''}`}
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                        </button>

                        {isRulesOpen && (
                            <div className="space-y-3 border-t border-[var(--border)] p-6 text-xs text-[var(--secondary)]">
                                <div className="rounded-lg border border-[var(--border)] bg-[var(--background)]/50 p-4 space-y-1.5">
                                    <p className="font-semibold text-[var(--foreground)]">Performance score</p>
                                    <p className="font-mono text-[var(--accent-strong)]">
                                        Score = CompletionRate × SpeedScore × VolumeBonus × 1000
                                    </p>
                                    <p>CompletionRate = CompletedTasks / TotalTasks</p>
                                    <p>SpeedScore = 1 / max(AvgTimePerCompletedTaskHours, 0.5)</p>
                                    <p>VolumeBonus = log10(CompletedTasks + 1) × 2</p>
                                </div>
                                <div className="rounded-lg border border-[var(--border)] bg-[var(--background)]/50 p-4 space-y-1.5">
                                    <p className="font-semibold text-[var(--foreground)]">Idle penalty</p>
                                    <p>Runs only when no task is active: 0.001 pts/sec (~3.6 pts/hr).</p>
                                    <p>Starts from the later of 1 Apr 2026 (00:00 IST) or your first tracked task.</p>
                                </div>
                                <div className="rounded-lg border border-[var(--border)] bg-[var(--background)]/50 p-4 space-y-1.5">
                                    <p className="font-semibold text-[var(--foreground)]">Bonus points</p>
                                    <p>GitHub: +10 points per commit.</p>
                                    <p>Chain: +10 for the first 3h block, +20 for the next, +30 for the next, and so on.</p>
                                </div>
                            </div>
                        )}
                    </section>
                </motion.div>
            </main>
        </div>
    );
}
