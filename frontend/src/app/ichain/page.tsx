'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { useToast } from '@/components/ui/toast';
import { CreateChainModal } from '@/components/ichain/CreateChainModal';
import { ChainCard } from '@/components/ichain/ChainCard';
import { fetchWithCache, getCachedData, setCachedData } from '@/lib/client-cache';

interface ChainItem {
    _id: string;
    name: string;
    status: 'Active' | 'Idle' | 'Burst';
    totalTime: number;
    maxTime?: number;
    members: Array<{ name?: string; image?: string | null; isWorking?: boolean; isMe?: boolean }>;
    isOwner?: boolean;
    createdAt?: string | Date;
}

export default function IChainPage() {
    const router = useRouter();
    const { toast } = useToast();
    const initialCached = getCachedData<{ chains?: ChainItem[] }>('/api/ichain');
    const [chains, setChains] = useState<ChainItem[]>(() => initialCached?.chains || []);
    const [isLoading, setIsLoading] = useState<boolean>(() => !initialCached);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'my' | 'all'>('my');

    const formatTime = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const formatCreatedAt = (value?: string | Date) => {
        if (!value) return null;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return null;

        return `${date.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        })}, ${date.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        })}`;
    };

    const fetchChains = async () => {
        try {
            const data = await fetchWithCache<{ chains?: ChainItem[] }>('/api/ichain', {
                dedupingIntervalMs: 2000,
            });
            if (data.chains) {
                setChains(data.chains);
            }
        } catch (error) {
            console.error('Failed to fetch chains:', error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchChains();
        const interval = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            fetchChains();
        }, 20000);
        return () => clearInterval(interval);
    }, []);

    const handleChainCreated = (newChain: ChainItem) => {
        setChains(prev => {
            const updatedChains = [newChain, ...prev];
            updatedChains.sort((a, b) => (b.maxTime || b.totalTime || 0) - (a.maxTime || a.totalTime || 0));
            setCachedData('/api/ichain', { chains: updatedChains });
            return updatedChains;
        });
    };

    const handleChainDeleted = (chainId: string) => {
        setChains(prev => {
            const next = prev.filter(c => c._id !== chainId);
            setCachedData('/api/ichain', { chains: next });
            return next;
        });
    };

    const myChains = chains
        .filter(chain => (chain.members || []).some((m) => m.isMe))
        .sort((a, b) => (b.createdAt ? new Date(b.createdAt).getTime() : 0) - (a.createdAt ? new Date(a.createdAt).getTime() : 0));

    const displayChains = activeTab === 'my' ? myChains : chains;

    return (
        <div className="app-page">
            <Sidebar />
            <main className="w-full flex-1 px-4 pb-16 pt-20 md:px-8 md:pt-8">
                <div className="mx-auto max-w-6xl space-y-6">
                    {/* Header */}
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="app-kicker mb-1.5">Accountability</p>
                            <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-3xl">
                                Chain
                            </h1>
                            <p className="mt-1 text-sm text-[var(--secondary)]">
                                Collaborative streaks that keep running as long as someone is working.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(true)}
                            className="app-btn-primary self-start sm:self-auto"
                        >
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 5v14m-7-7h14" />
                            </svg>
                            Create chain
                        </button>
                    </div>

                    {/* Controls */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="app-tab-group w-fit">
                            <button
                                type="button"
                                onClick={() => setActiveTab('my')}
                                className={`app-tab ${activeTab === 'my' ? 'app-tab-active' : ''}`}
                            >
                                My chains ({myChains.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('all')}
                                className={`app-tab ${activeTab === 'all' ? 'app-tab-active' : ''}`}
                            >
                                All chains ({chains.length})
                            </button>
                        </div>
                    </div>

                    {/* List */}
                    {isLoading ? (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {[1, 2, 3].map(i => (
                                <div key={i} className="app-card h-44 animate-pulse" />
                            ))}
                        </div>
                    ) : displayChains.length === 0 ? (
                        <div className="app-card px-6 py-16 text-center">
                            <p className="text-sm font-medium text-[var(--foreground)]">
                                {activeTab === 'my' ? "You aren't in any chains yet" : 'No chains found'}
                            </p>
                            <p className="mt-1 text-xs text-[var(--muted)]">
                                {activeTab === 'my'
                                    ? 'Join an existing chain or start your own squad.'
                                    : 'Start a productivity chain with your team.'}
                            </p>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(true)}
                                className="app-btn-secondary mt-5"
                            >
                                Create your first chain
                            </button>
                        </div>
                    ) : activeTab === 'my' ? (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {displayChains.map((chain) => (
                                <ChainCard
                                    key={chain._id}
                                    chain={chain}
                                    onDelete={handleChainDeleted}
                                />
                            ))}
                        </div>
                    ) : (
                        <div className="app-card overflow-hidden">
                            <div className="hidden items-center justify-between border-b border-[var(--border)] bg-[var(--background)]/40 px-4 py-2.5 text-[11px] font-medium text-[var(--muted)] sm:flex">
                                <span>Chain</span>
                                <span>Max streak</span>
                            </div>
                            {displayChains.map((chain, index) => (
                                <div
                                    key={chain._id}
                                    onClick={() => router.push(`/ichain/${chain._id}`)}
                                    className="group flex cursor-pointer flex-col gap-3 border-b border-[var(--border)] px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--surface-2)]/50 sm:flex-row sm:items-center sm:justify-between"
                                >
                                    <div className="flex min-w-0 items-center gap-3.5">
                                        <span className="w-7 shrink-0 font-mono text-xs font-medium text-[var(--muted)] tabular-nums">
                                            #{index + 1}
                                        </span>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h3 className="truncate text-sm font-semibold text-[var(--foreground)] group-hover:text-[var(--accent-strong)] transition-colors">
                                                    {chain.name}
                                                </h3>
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        navigator.clipboard.writeText(`${window.location.origin}/ichain/${chain._id}`);
                                                        toast({ variant: 'success', title: 'Invite link copied' });
                                                    }}
                                                    className="rounded p-1 text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
                                                    title="Copy invite link"
                                                    aria-label="Copy invite link"
                                                >
                                                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                                                    </svg>
                                                </button>
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                                                <span>{(chain.members || []).length} members</span>
                                                <span className="text-[var(--border-strong)]">·</span>
                                                <span className={`inline-flex items-center gap-1 font-medium ${
                                                    chain.status === 'Burst'
                                                        ? 'text-[var(--danger)]'
                                                        : chain.status === 'Active'
                                                            ? 'text-[var(--accent-strong)]'
                                                            : 'text-[var(--warning)]'
                                                }`}>
                                                    <span className={`h-1.5 w-1.5 rounded-full ${
                                                        chain.status === 'Burst'
                                                            ? 'bg-[var(--danger)]'
                                                            : chain.status === 'Active'
                                                                ? 'bg-[var(--accent)]'
                                                                : 'bg-[var(--warning)]'
                                                    }`} />
                                                    {chain.status}
                                                </span>
                                                {formatCreatedAt(chain.createdAt) && (
                                                    <>
                                                        <span className="hidden text-[var(--border-strong)] sm:inline">·</span>
                                                        <span className="hidden sm:inline">{formatCreatedAt(chain.createdAt)}</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="pl-10 sm:pl-0 sm:text-right">
                                        <span className="inline-block rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 font-mono text-sm font-semibold tabular-nums text-[var(--foreground)]">
                                            {formatTime(chain.maxTime || chain.totalTime || 0)}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <CreateChainModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    onChainCreated={handleChainCreated}
                />
            </main>
        </div>
    );
}
