'use client';

import { useState, useEffect, useRef } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useSession } from 'next-auth/react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { fetchWithCache, getCachedData, setCachedData } from '@/lib/client-cache';

interface Idea {
    _id: string;
    title: string;
    details: string;
    isPublic: boolean;
    createdBy?: string;
    isOwner?: boolean;
    username?: string;
    createdAt: string;
}

export default function IdeasPage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const { toast } = useToast();
    const { confirm: confirmAction } = useConfirm();
    const initialCached = getCachedData<{ ideas?: Idea[] }>('/api/ideas');
    const [ideas, setIdeas] = useState<Idea[]>(() => initialCached?.ideas || []);
    const [loading, setLoading] = useState<boolean>(() => !initialCached);
    const [formOpen, setFormOpen] = useState(false);
    const [title, setTitle] = useState('');
    const [details, setDetails] = useState('');
    const [isPublic, setIsPublic] = useState(true);
    const [saving, setSaving] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [filter, setFilter] = useState<'all' | 'mine' | 'public'>('all');
    const [search, setSearch] = useState('');
    const titleRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (status === 'loading') return;
        setIdeas([]);
        fetchIdeas();
    }, [status, session?.user?.email]);

    useEffect(() => {
        if (formOpen) setTimeout(() => titleRef.current?.focus(), 60);
    }, [formOpen]);

    const fetchIdeas = async () => {
        try {
            const data = await fetchWithCache<{ ideas?: Idea[] }>('/api/ideas', {
                dedupingIntervalMs: 2000,
            });
            if (data.ideas) setIdeas(data.ideas);
        } catch (err) {
            console.error('Failed to fetch ideas:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        if (!title.trim() || saving) return;
        setSaving(true);
        try {
            const res = await fetch('/api/ideas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: title.trim(), details: details.trim(), isPublic }),
            });
            if (!res.ok) throw new Error('Failed');
            const data = await res.json();
            setIdeas(prev => {
                const next = [data.idea, ...prev];
                setCachedData('/api/ideas', { ideas: next });
                return next;
            });
            setTitle('');
            setDetails('');
            setIsPublic(true);
            setFormOpen(false);
        } catch (err) {
            console.error('Failed to save idea:', err);
        } finally {
            setSaving(false);
        }
    };

    const handleToggleVisibility = async (idea: Idea) => {
        if (togglingId) return;
        setTogglingId(idea._id);
        setIdeas(prev => {
            const next = prev.map(i => i._id === idea._id ? { ...i, isPublic: !i.isPublic } : i);
            setCachedData('/api/ideas', { ideas: next });
            return next;
        });
        try {
            const res = await fetch(`/api/ideas/${idea._id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ isPublic: !idea.isPublic }),
            });
            if (!res.ok) {
                setIdeas(prev => {
                    const next = prev.map(i => i._id === idea._id ? { ...i, isPublic: idea.isPublic } : i);
                    setCachedData('/api/ideas', { ideas: next });
                    return next;
                });
            }
        } catch {
            setIdeas(prev => {
                const next = prev.map(i => i._id === idea._id ? { ...i, isPublic: idea.isPublic } : i);
                setCachedData('/api/ideas', { ideas: next });
                return next;
            });
        } finally {
            setTogglingId(null);
        }
    };

    const handleDelete = async (ideaId: string) => {
        const idea = ideas.find((entry) => entry._id === ideaId);
        const confirmed = await confirmAction({
            title: `Delete "${idea?.title || 'this idea'}"?`,
            description: 'The idea and its discussion will be removed permanently.',
            confirmLabel: 'Delete idea',
            destructive: true,
        });
        if (!confirmed) return;

        setIdeas(prev => {
            const next = prev.filter(i => i._id !== ideaId);
            setCachedData('/api/ideas', { ideas: next });
            return next;
        });
        try {
            const response = await fetch(`/api/ideas/${ideaId}`, { method: 'DELETE' });
            if (!response.ok) throw new Error('Delete failed');
            toast({ variant: 'success', title: 'Idea deleted' });
        } catch {
            toast({ variant: 'error', title: 'Could not delete idea' });
            fetchIdeas();
        }
    };

    const filteredIdeas = ideas.filter(idea => {
        if (filter === 'mine' && !idea.isOwner) return false;
        if (filter === 'public' && !idea.isPublic) return false;
        const normalizedSearch = search.trim().toLowerCase();
        if (normalizedSearch) {
            const haystack = `${idea.title} ${idea.details} ${idea.username || ''}`.toLowerCase();
            if (!haystack.includes(normalizedSearch)) return false;
        }
        return true;
    });

    const publicCount = ideas.filter(i => i.isPublic).length;
    const privateCount = ideas.filter(i => !i.isPublic && i.isOwner).length;

    return (
        <div className="app-page">
            <Sidebar />
            <main className="w-full flex-1 px-4 pb-16 pt-20 md:px-8 md:pt-8">
                <div className="mx-auto max-w-5xl space-y-6">
                    {/* Header */}
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="app-kicker mb-1.5">Notebook</p>
                            <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] md:text-3xl">
                                Ideas
                            </h1>
                            <p className="mt-1 text-sm text-[var(--secondary)]">
                                Capture, share, and discuss ideas with the workspace.
                            </p>
                        </div>
                        {session && (
                            <button
                                type="button"
                                onClick={() => setFormOpen(prev => !prev)}
                                className={formOpen ? 'app-btn-secondary self-start sm:self-auto' : 'app-btn-primary self-start sm:self-auto'}
                            >
                                {formOpen ? 'Cancel' : (
                                    <>
                                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 5v14m-7-7h14" />
                                        </svg>
                                        New idea
                                    </>
                                )}
                            </button>
                        )}
                    </div>

                    {/* Stats Row */}
                    <div className="grid grid-cols-3 gap-3">
                        <div className="app-card px-4 py-3.5">
                            <p className="text-xs font-medium text-[var(--muted)]">Total</p>
                            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--foreground)]">{ideas.length}</p>
                        </div>
                        <div className="app-card px-4 py-3.5">
                            <p className="text-xs font-medium text-[var(--muted)]">Public</p>
                            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-strong)]">{publicCount}</p>
                        </div>
                        <div className="app-card px-4 py-3.5">
                            <p className="text-xs font-medium text-[var(--muted)]">Private</p>
                            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--secondary)]">{privateCount}</p>
                        </div>
                    </div>

                    {/* New Idea Form */}
                    <AnimatePresence>
                        {formOpen && session && (
                            <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.18 }}
                                className="overflow-hidden"
                            >
                                <div className="app-card flex flex-col gap-3 p-5">
                                    <h2 className="text-sm font-semibold text-[var(--foreground)]">New idea</h2>
                                    <input
                                        ref={titleRef}
                                        type="text"
                                        value={title}
                                        onChange={e => setTitle(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSave()}
                                        placeholder="Idea title…"
                                        maxLength={100}
                                        className="app-input"
                                    />
                                    <textarea
                                        value={details}
                                        onChange={e => setDetails(e.target.value)}
                                        placeholder="Details, context, or links (optional)…"
                                        rows={4}
                                        className="app-input resize-none"
                                    />
                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                        <button
                                            type="button"
                                            onClick={() => setIsPublic(p => !p)}
                                            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                                                isPublic
                                                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                                                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--secondary)]'
                                            }`}
                                        >
                                            <span className={`h-1.5 w-1.5 rounded-full ${isPublic ? 'bg-[var(--accent)]' : 'bg-[var(--muted)]'}`} />
                                            {isPublic ? 'Public' : 'Private'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleSave}
                                            disabled={!title.trim() || saving}
                                            className="app-btn-primary"
                                        >
                                            {saving ? 'Saving…' : 'Save idea'}
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Filter Tabs */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="app-tab-group w-fit">
                            {(['all', 'mine', 'public'] as const).map(f => (
                                <button
                                    key={f}
                                    type="button"
                                    onClick={() => setFilter(f)}
                                    className={`app-tab ${filter === f ? 'app-tab-active' : ''}`}
                                >
                                    {f === 'all' ? 'All' : f === 'mine' ? 'My ideas' : 'Public'}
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
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Search ideas…"
                                className="app-input pl-9 py-1.5 text-[13px]"
                                aria-label="Search ideas"
                            />
                        </div>
                    </div>

                    {/* Ideas List */}
                    {loading ? (
                        <div className="space-y-3">
                            {[1, 2, 3].map(i => (
                                <div key={i} className="app-card h-28 animate-pulse" />
                            ))}
                        </div>
                    ) : filteredIdeas.length === 0 ? (
                        <div className="app-card px-6 py-16 text-center">
                            <p className="text-sm font-medium text-[var(--foreground)]">
                                {search.trim() ? 'No ideas match your search' : 'No ideas yet'}
                            </p>
                            <p className="mt-1 text-xs text-[var(--muted)]">
                                {search.trim()
                                    ? 'Try a different keyword or clear the search.'
                                    : session
                                        ? 'Click "New idea" to capture your first one.'
                                        : 'Sign in to add ideas.'}
                            </p>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-3">
                            <AnimatePresence initial={false}>
                                {filteredIdeas.map(idea => {
                                    const isOwner = Boolean(idea.isOwner);
                                    return (
                                        <motion.div
                                            key={idea._id}
                                            initial={{ opacity: 0, y: -6 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, x: -10 }}
                                            transition={{ duration: 0.14 }}
                                            className="app-card app-card-interactive group cursor-pointer p-5"
                                            onClick={() => router.push(`/ideas/${idea._id}`)}
                                        >
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="min-w-0 flex-1">
                                                    <h3 className="break-words text-[15px] font-semibold leading-snug text-[var(--foreground)] group-hover:text-[var(--accent-strong)] transition-colors">
                                                        {idea.title}
                                                    </h3>
                                                    {idea.details && (
                                                        <p className="mt-1.5 line-clamp-3 break-words text-[13.5px] leading-relaxed text-[var(--secondary)]">
                                                            {idea.details}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="flex shrink-0 items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (isOwner) handleToggleVisibility(idea);
                                                        }}
                                                        disabled={!isOwner || togglingId === idea._id}
                                                        title={isOwner ? `Click to make ${idea.isPublic ? 'private' : 'public'}` : undefined}
                                                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                                                            idea.isPublic
                                                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                                                                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]'
                                                        } ${isOwner ? 'cursor-pointer hover:opacity-80' : 'cursor-default'} ${togglingId === idea._id ? 'opacity-40' : ''}`}
                                                    >
                                                        <span className={`h-1.5 w-1.5 rounded-full ${idea.isPublic ? 'bg-[var(--accent)]' : 'bg-[var(--muted)]'}`} />
                                                        {idea.isPublic ? 'Public' : 'Private'}
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-medium text-[var(--secondary)]">
                                                        {idea.username || 'Anonymous'}
                                                    </span>
                                                    <span className="text-[var(--border-strong)]">·</span>
                                                    <span>
                                                        {new Date(idea.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    {isOwner && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleDelete(idea._id);
                                                            }}
                                                            className="cursor-pointer text-xs text-[var(--muted)] opacity-0 transition-all hover:text-[var(--danger)] group-hover:opacity-100"
                                                        >
                                                            Delete
                                                        </button>
                                                    )}
                                                    <span className="inline-flex items-center gap-1.5 text-[var(--muted)] transition-colors group-hover:text-[var(--foreground)]">
                                                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                            <path d="m3 21 1.9-5.7a8.5 8.5 0 1 1 3.8 3.8z" />
                                                        </svg>
                                                        Discuss
                                                    </span>
                                                </div>
                                            </div>
                                        </motion.div>
                                    );
                                })}
                            </AnimatePresence>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
