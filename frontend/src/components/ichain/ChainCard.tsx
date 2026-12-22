'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm-dialog';

interface ChainMember {
    name?: string;
    image?: string | null;
    isWorking?: boolean;
    isMe?: boolean;
}

interface ChainCardProps {
    chain: {
        _id: string;
        name: string;
        status: 'Active' | 'Idle' | 'Burst';
        totalTime: number;
        maxTime?: number;
        members: ChainMember[];
        burstAt?: number;
        isOwner?: boolean;
        createdAt?: string | Date;
    };
    rank?: number;
    onDelete?: (chainId: string) => void;
}

export function ChainCard({ chain, rank, onDelete }: ChainCardProps) {
    const { toast } = useToast();
    const { confirm: confirmAction } = useConfirm();
    const [isDeleting, setIsDeleting] = useState(false);
    const [isCopied, setIsCopied] = useState(false);
    const activeMembers = (chain.members || []).filter(m => m.isWorking).length;
    const canDelete = Boolean(chain.isOwner);

    const handleDelete = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();

        const confirmed = await confirmAction({
            title: `Delete "${chain.name}"?`,
            description: 'The chain and its member contributions will be removed. Chain points are recalculated.',
            confirmLabel: 'Delete chain',
            destructive: true,
        });
        if (!confirmed) return;

        setIsDeleting(true);
        try {
            const response = await fetch(`/api/ichain/${chain._id}`, {
                method: 'DELETE',
            });
            if (response.ok) {
                onDelete?.(chain._id);
                toast({ variant: 'success', title: 'Chain deleted' });
            } else {
                const data = await response.json().catch(() => ({}));
                toast({ variant: 'error', title: 'Could not delete chain', description: data.error || 'Please try again.' });
            }
        } catch (error) {
            console.error('Failed to delete chain:', error);
            toast({ variant: 'error', title: 'Could not delete chain' });
        } finally {
            setIsDeleting(false);
        }
    };

    const handleShare = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const url = `${window.location.origin}/ichain/${chain._id}`;
        navigator.clipboard.writeText(url);
        setIsCopied(true);
        toast({ variant: 'success', title: 'Invite link copied' });
        setTimeout(() => setIsCopied(false), 2000);
    };

    const statusMeta = {
        Active: { dot: 'bg-[var(--accent)]', text: 'text-[var(--accent-strong)]', pill: 'border-[var(--accent-border)] bg-[var(--accent-soft)]' },
        Idle: { dot: 'bg-[var(--warning)]', text: 'text-[var(--warning)]', pill: 'border-amber-500/30 bg-amber-500/10' },
        Burst: { dot: 'bg-[var(--danger)]', text: 'text-[var(--danger)]', pill: 'border-red-500/30 bg-red-500/10' },
    }[chain.status];

    const formatTime = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const formatCreatedAt = (value?: string | Date) => {
        if (!value) return null;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return null;
        return date.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    };

    const createdAt = formatCreatedAt(chain.createdAt);

    return (
        <Link href={`/ichain/${chain._id}`} className="group block h-full">
            <motion.div
                whileHover={{ y: -2 }}
                transition={{ duration: 0.15 }}
                className="app-card app-card-interactive flex h-full flex-col justify-between p-5"
            >
                <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                {rank && (
                                    <span className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--secondary)]">
                                        #{rank}
                                    </span>
                                )}
                                <h3 className="truncate text-[15px] font-semibold text-[var(--foreground)] group-hover:text-[var(--accent-strong)] transition-colors">
                                    {chain.name}
                                </h3>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.pill} ${statusMeta.text}`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot} ${chain.status === 'Active' ? 'animate-pulse-live' : ''}`} />
                                    {chain.status}
                                </span>
                                {createdAt && (
                                    <span className="text-[11px] text-[var(--muted)]">{createdAt}</span>
                                )}
                            </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                            <button
                                type="button"
                                onClick={handleShare}
                                className="rounded-md p-1.5 text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
                                title="Share chain"
                                aria-label="Share chain"
                            >
                                {isCopied ? (
                                    <svg className="h-3.5 w-3.5 text-[var(--accent-strong)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M5 13l4 4L19 7" />
                                    </svg>
                                ) : (
                                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                                    </svg>
                                )}
                            </button>
                            {canDelete && (
                                <button
                                    type="button"
                                    onClick={handleDelete}
                                    disabled={isDeleting}
                                    className="rounded-md p-1.5 text-[var(--muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                                    title="Delete chain"
                                    aria-label="Delete chain"
                                >
                                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                </button>
                            )}
                        </div>
                    </div>

                    <div>
                        <p className="text-[11px] font-medium text-[var(--muted)]">Total chain time</p>
                        <p className="mt-0.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--foreground)]">
                            {formatTime(chain.totalTime)}
                        </p>
                    </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-3.5">
                    <div className="flex items-center gap-2.5">
                        <div className="flex -space-x-2">
                            {(chain.members || []).slice(0, 3).map((member, i) => (
                                <div
                                    key={i}
                                    className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--surface)] bg-[var(--surface-2)] text-[10px] font-semibold text-[var(--foreground)]"
                                >
                                    {member.image ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={member.image} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        (member.name || '?')[0]
                                    )}
                                </div>
                            ))}
                            {(chain.members || []).length > 3 && (
                                <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--surface-2)] text-[10px] font-medium text-[var(--secondary)]">
                                    +{(chain.members || []).length - 3}
                                </div>
                            )}
                        </div>
                        <span className="text-xs text-[var(--muted)] tabular-nums">
                            {activeMembers}/{(chain.members || []).length} active
                        </span>
                    </div>
                    <span className="text-xs font-medium text-[var(--muted)] transition-colors group-hover:text-[var(--foreground)]">
                        Open →
                    </span>
                </div>
            </motion.div>
        </Link>
    );
}
