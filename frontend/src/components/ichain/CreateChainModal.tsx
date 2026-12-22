'use client';

import { useState, useEffect } from 'react';

interface CreatedChain {
    _id: string;
    name: string;
    status: 'Active' | 'Idle' | 'Burst';
    totalTime: number;
    maxTime?: number;
    members: Array<{ name?: string; image?: string | null; isWorking?: boolean; isMe?: boolean }>;
    isOwner?: boolean;
    createdAt?: string | Date;
}

interface CreateChainModalProps {
    isOpen: boolean;
    onClose: () => void;
    onChainCreated: (chain: CreatedChain) => void;
}

export function CreateChainModal({ isOpen, onClose, onChainCreated }: CreateChainModalProps) {
    const [name, setName] = useState('');
    const [memberInput, setMemberInput] = useState('');
    const [suggestions, setSuggestions] = useState<{ username?: string; image?: string | null }[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [members, setMembers] = useState<string[]>([]);
    const [whatsappLink, setWhatsappLink] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isCheckingMember, setIsCheckingMember] = useState(false);
    const [memberError, setMemberError] = useState('');

    useEffect(() => {
        if (!isOpen) return;

        const fetchSuggestions = async () => {
            const query = memberInput.trim();
            if (!query) {
                setSuggestions([]);
                setShowSuggestions(false);
                return;
            }

            try {
                const res = await fetch(`/api/user/search?q=${encodeURIComponent(query)}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data.users && data.users.length > 0) {
                        setSuggestions(data.users);
                        setShowSuggestions(true);
                    } else {
                        setShowSuggestions(false);
                    }
                }
            } catch (error) {
                console.error("Error fetching suggestions", error);
            }
        };

        const timeoutId = setTimeout(fetchSuggestions, 300);
        return () => clearTimeout(timeoutId);
    }, [memberInput, isOpen]);

    if (!isOpen) return null;

    const handleAddMember = async () => {
        const identifier = memberInput.trim();
        if (!identifier) return;

        setMemberError('');
        if (members.includes(identifier)) {
            setMemberError('Member already added.');
            return;
        }

        setIsCheckingMember(true);
        try {
            const response = await fetch(`/api/user/lookup?identifier=${encodeURIComponent(identifier)}`);
            const data = await response.json();

            if (!response.ok || !data.exists) {
                setMemberError('User not found in database.');
                return;
            }

            setMembers([...members, identifier]);
            setMemberInput('');
        } catch (error) {
            console.error('Error checking member:', error);
            setMemberError('Unable to verify user right now.');
        } finally {
            setIsCheckingMember(false);
        }
    };

    const removeMember = (identifier: string) => {
        setMembers(members.filter(m => m !== identifier));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name) return;

        setIsSubmitting(true);
        try {
            const response = await fetch('/api/ichain', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name,
                    members,
                    whatsappLink,
                }),
            });

            if (response.ok) {
                const data = await response.json();
                onChainCreated(data.chain);
                onClose();
                setName('');
                setMembers([]);
                setWhatsappLink('');
                setMemberError('');
            } else {
                const data = await response.json();
                setMemberError(data.error || 'Failed to create chain');
            }
        } catch (error) {
            console.error('Error creating chain:', error);
            setMemberError('Failed to create chain. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[3px]"
            onClick={onClose}
        >
            <div
                className="w-full max-w-md overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
                    <h2 className="text-base font-semibold text-[var(--foreground)]">Create new chain</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close modal"
                        className="rounded-md p-1 text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
                    >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 p-5">
                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--secondary)]">Chain name</label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Deep Work Squad"
                            className="app-input"
                            required
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--secondary)]">
                            Add members (email or username)
                        </label>
                        <div className="relative flex gap-2">
                            <input
                                type="text"
                                value={memberInput}
                                onChange={(e) => setMemberInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddMember())}
                                onFocus={() => memberInput.trim() && setShowSuggestions(true)}
                                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                                placeholder="username or email"
                                className="app-input flex-1"
                            />
                            <button
                                type="button"
                                onClick={handleAddMember}
                                disabled={isCheckingMember}
                                className="app-btn-secondary shrink-0"
                            >
                                {isCheckingMember ? 'Checking…' : 'Add'}
                            </button>

                            {showSuggestions && suggestions.length > 0 && (
                                <div className="absolute left-0 right-0 top-[calc(100%+0.375rem)] z-50 max-h-48 overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]">
                                    {suggestions.map((suggestion, index) => {
                                        const identifier = suggestion.username;
                                        if (!identifier) return null;
                                        return (
                                            <div
                                                key={index}
                                                className="flex cursor-pointer items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5 transition-colors last:border-0 hover:bg-[var(--surface-2)]"
                                                onClick={() => {
                                                    setMemberError('');
                                                    if (!members.includes(identifier)) {
                                                        setMembers([...members, identifier]);
                                                    } else {
                                                        setMemberError('Member already added.');
                                                    }
                                                    setMemberInput('');
                                                    setShowSuggestions(false);
                                                }}
                                            >
                                                <span className="text-[13px] font-medium text-[var(--foreground)]">{suggestion.username}</span>
                                                <span className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--muted)]">
                                                    Add
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                        {memberError && (
                            <p className="mt-1.5 text-xs text-[var(--danger)]">{memberError}</p>
                        )}

                        {members.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {members.map(identifier => (
                                    <div
                                        key={identifier}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--foreground)]"
                                    >
                                        <span>{identifier}</span>
                                        <button
                                            type="button"
                                            onClick={() => removeMember(identifier)}
                                            className="text-[var(--muted)] hover:text-[var(--foreground)]"
                                            aria-label={`Remove ${identifier}`}
                                        >
                                            <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                            </svg>
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--secondary)]">
                            WhatsApp group link (optional)
                        </label>
                        <input
                            type="url"
                            value={whatsappLink}
                            onChange={(e) => setWhatsappLink(e.target.value)}
                            placeholder="https://chat.whatsapp.com/…"
                            className="app-input"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button type="button" onClick={onClose} className="app-btn-secondary">
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="app-btn-primary"
                            disabled={isSubmitting || isCheckingMember || !name}
                        >
                            {isSubmitting ? 'Creating…' : 'Create chain'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
