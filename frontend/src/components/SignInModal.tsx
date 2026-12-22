'use client';

import { signIn } from 'next-auth/react';
import { useState } from 'react';

interface SignInModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function SignInModal({ isOpen, onClose }: SignInModalProps) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isSignUp, setIsSignUp] = useState(false);
    const showDemoEmailForm = process.env.NEXT_PUBLIC_ALLOW_DEMO_CREDENTIALS === 'true';

    if (!isOpen) return null;

    const handleGoogleSignIn = async () => {
        await signIn('google', { callbackUrl: '/itime' });
    };

    const handleEmailSignIn = async (e: React.FormEvent) => {
        e.preventDefault();
        await signIn('credentials', {
            email,
            password,
            callbackUrl: '/itime',
        });
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[3px]"
            onClick={onClose}
        >
            <div
                className="w-full max-w-sm rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-[var(--shadow-lg)]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="mb-6 flex items-start justify-between gap-4">
                    <div>
                        <div className="mb-3 flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--surface-2)]">
                                <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                            </span>
                            <span className="text-xs font-semibold tracking-tight text-[var(--secondary)]">Infinwork</span>
                        </div>
                        <h2 className="text-xl font-semibold tracking-tight text-[var(--foreground)]">
                            Sign in to iTime
                        </h2>
                        <p className="mt-1 text-sm text-[var(--secondary)]">
                            Track tasks, time, and score across devices.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close sign in dialog"
                        className="rounded-md p-1 text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
                    >
                        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-[var(--background)] transition-opacity hover:opacity-90"
                >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    Continue with Google
                </button>

                {showDemoEmailForm && (
                    <>
                        <div className="relative my-5">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-[var(--border)]" />
                            </div>
                            <div className="relative flex justify-center text-xs">
                                <span className="bg-[var(--surface)] px-2 text-[var(--muted)]">Or continue with email</span>
                            </div>
                        </div>

                        <form onSubmit={handleEmailSignIn} className="space-y-3">
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--secondary)]">Email</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@example.com"
                                    className="app-input"
                                    required
                                />
                            </div>
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[var(--secondary)]">Password</label>
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="app-input"
                                    required
                                />
                            </div>
                            <button type="submit" className="app-btn-secondary w-full py-2.5">
                                {isSignUp ? 'Sign up' : 'Sign in'}
                            </button>
                        </form>

                        <div className="mt-4 text-center text-xs text-[var(--muted)]">
                            {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
                            <button
                                type="button"
                                onClick={() => setIsSignUp(!isSignUp)}
                                className="font-medium text-[var(--foreground)] hover:underline"
                            >
                                {isSignUp ? 'Sign in' : 'Sign up'}
                            </button>
                        </div>
                    </>
                )}

                <div className="mt-5 border-t border-[var(--border)] pt-4">
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full cursor-pointer text-center text-xs font-medium text-[var(--muted)] transition-colors hover:text-[var(--foreground)]"
                    >
                        Continue as guest (local storage only)
                    </button>
                </div>
            </div>
        </div>
    );
}
