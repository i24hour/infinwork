'use client';

import { useState, useEffect, useCallback, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSession, signIn, signOut } from 'next-auth/react';
import { MobileNav } from '@/components/MobileNav';
import {
    clearAllCache,
    fetchWithCache,
    getCachedData,
    getInitialIsLightTheme,
    prefetchJson,
    subscribeCache,
} from '@/lib/client-cache';

interface NavItem {
    href: string;
    label: string;
    prefetchEndpoints?: string[];
    icon: ReactNode;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
    {
        title: 'Workspace',
        items: [
            {
                href: '/workers',
                label: 'Workers',
                prefetchEndpoints: ['/api/workers'],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zM8 11c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
                ),
            },
            {
                href: '/itime',
                label: 'iTime',
                prefetchEndpoints: ['/api/itime', '/api/user/settings'],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M12 7v5l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                ),
            },
            {
                href: '/ichain',
                label: 'Chain',
                prefetchEndpoints: ['/api/ichain'],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M13.828 10.172a4 4 0 010 5.656l-2 2a4 4 0 01-5.656-5.656l1-1m7.656-3.656a4 4 0 00-5.656 0l-2 2a4 4 0 005.656 5.656l1-1" />
                ),
            },
            {
                href: '/ideas',
                label: 'Ideas',
                prefetchEndpoints: ['/api/ideas'],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M9.663 17h4.674M12 3a6 6 0 00-3.6 10.8c.5.4.8 1 .8 1.7V17h5.6v-1.5c0-.7.3-1.3.8-1.7A6 6 0 0012 3z" />
                ),
            },
            {
                href: '/sf-tracker',
                label: 'SF Tracker',
                prefetchEndpoints: ['/api/sf-tracker'],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                ),
            },
            {
                href: '/steps',
                label: 'Step-by-step',
                prefetchEndpoints: [],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M9 5h10M9 12h10M9 19h10M5 5h.01M5 12h.01M5 19h.01" />
                ),
            },
            {
                href: '/workbench',
                label: 'Workbench',
                prefetchEndpoints: [],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M4 7h16M4 12h10m-10 5h6m6-1l2 2 4-4" />
                ),
            },
        ],
    },
    {
        title: 'Explore',
        items: [
            {
                href: '/rank-politician',
                label: 'Rank Politician',
                prefetchEndpoints: ['/api/rank-politician?sortBy=onPortfolioPct'],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M4 20h16M7 16V9m5 7V5m5 11v-4" />
                ),
            },
            {
                href: '/profile',
                label: 'Profile',
                prefetchEndpoints: ['/api/profile'],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                ),
            },
            {
                href: '/info',
                label: 'Scoring Rules',
                prefetchEndpoints: [],
                icon: (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                ),
            },
        ],
    },
];

const SETTINGS_ITEM: NavItem = {
    href: '/settings',
    label: 'Settings',
    prefetchEndpoints: ['/api/user/settings'],
    icon: (
        <>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </>
    ),
};

const ALL_NAV_ITEMS = [...NAV_GROUPS.flatMap((group) => group.items), SETTINGS_ITEM];

function BrandMark() {
    return (
        <Link href="/workers" className="group flex items-center gap-2.5 outline-none">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] transition-colors group-hover:border-[var(--accent-border)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-[var(--foreground)]">
                Infinwork
            </span>
        </Link>
    );
}

export function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const { data: session, status } = useSession();
    const [isOpen, setIsOpen] = useState(false);
    const [userProfile, setUserProfile] = useState<{ username?: string; image?: string }>(() => {
        const cached = getCachedData<{ username?: string }>('/api/user/settings');
        return cached?.username ? { username: cached.username } : {};
    });
    const [theme, setTheme] = useState<'dark' | 'light'>('dark');
    const [isRefreshing, setIsRefreshing] = useState(false);

    const handleForceUpdate = useCallback(async () => {
        if (isRefreshing) return;
        setIsRefreshing(true);
        try {
            clearAllCache();
            const tasks: Promise<unknown>[] = [];
            if ('serviceWorker' in navigator) {
                tasks.push(
                    navigator.serviceWorker
                        .getRegistrations()
                        .then((regs) => Promise.all(regs.map((reg) => reg.update())))
                        .catch(() => {})
                );
            }
            if ('caches' in window) {
                tasks.push(
                    window.caches
                        .keys()
                        .then((keys) => Promise.all(keys.map((key) => window.caches.delete(key))))
                        .catch(() => {})
                );
            }
            if (tasks.length > 0) {
                await Promise.race([
                    Promise.all(tasks),
                    new Promise((resolve) => window.setTimeout(resolve, 1500)),
                ]);
            }
        } finally {
            window.location.reload();
        }
    }, [isRefreshing]);

    useEffect(() => {
        const root = document.documentElement;
        const sync = () => {
            const isLight = root.getAttribute('data-theme') === 'light' || getInitialIsLightTheme();
            setTheme(isLight ? 'light' : 'dark');
            if (isLight && root.getAttribute('data-theme') !== 'light') {
                root.setAttribute('data-theme', 'light');
            }
        };
        sync();
        const observer = new MutationObserver(() => {
            setTheme(root.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
        });
        observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        return () => observer.disconnect();
    }, []);

    const applyTheme = useCallback((next: 'dark' | 'light') => {
        setTheme(next);
        if (next === 'light') {
            document.documentElement.setAttribute('data-theme', 'light');
            try { localStorage.setItem('app-theme', 'light'); } catch {}
        } else {
            document.documentElement.removeAttribute('data-theme');
            try { localStorage.setItem('app-theme', 'dark'); } catch {}
        }
    }, []);

    // Eagerly prefetch all top-level routes so SPA transitions are instant
    useEffect(() => {
        for (const item of ALL_NAV_ITEMS) {
            router.prefetch(item.href);
        }
    }, [router]);

    useEffect(() => {
        return subscribeCache<{ username?: string }>('/api/user/settings', (data) => {
            if (data?.username) {
                setUserProfile((prev) => (prev.username === data.username ? prev : { ...prev, username: data.username }));
            }
        });
    }, []);

    const fetchUserProfile = useCallback(async () => {
        try {
            const data = await fetchWithCache<{ username?: string }>('/api/user/settings', {
                dedupingIntervalMs: 5000,
            });
            if (data?.username) {
                setUserProfile((prev) => (prev.username === data.username ? prev : { ...prev, username: data.username }));
            }
        } catch (err) {
            console.error('Error fetching profile in sidebar:', err);
        }
    }, []);

    useEffect(() => {
        if (!session?.user?.email) return;

        // Initial hydration is intentional; the subsequent updates come from
        // the interval and visibility listener.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchUserProfile();

        const interval = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            fetchUserProfile();
        }, 60000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                fetchUserProfile();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [fetchUserProfile, session?.user?.email]);

    const handleWarmNav = useCallback((item: NavItem) => {
        router.prefetch(item.href);
        if (!item.prefetchEndpoints) return;
        for (const endpoint of item.prefetchEndpoints) {
            if (
                (endpoint === '/api/profile' || endpoint === '/api/itime' || endpoint === '/api/user/settings' || endpoint === '/api/sf-tracker') &&
                status !== 'authenticated'
            ) {
                continue;
            }
            prefetchJson(endpoint, 15000);
        }
    }, [router, status]);

    const renderNavLink = (item: NavItem) => {
        const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(`${item.href}/`));
        return (
            <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onMouseEnter={() => handleWarmNav(item)}
                onFocus={() => handleWarmNav(item)}
                onTouchStart={() => handleWarmNav(item)}
                onClick={() => setIsOpen(false)}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors duration-150 ${
                    isActive
                        ? 'bg-[var(--surface-2)] text-[var(--foreground)]'
                        : 'text-[var(--secondary)] hover:bg-[var(--surface-2)]/70 hover:text-[var(--foreground)]'
                }`}
            >
                {isActive && (
                    <span
                        className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[var(--accent)]"
                        aria-hidden="true"
                    />
                )}
                <svg
                    className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                        isActive ? 'text-[var(--accent-strong)]' : 'text-[var(--muted)] group-hover:text-[var(--secondary)]'
                    }`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    {item.icon}
                </svg>
                <span className="truncate">{item.label}</span>
            </Link>
        );
    };

    return (
        <>
            {/* Mobile Header */}
            <header className="fixed left-0 right-0 top-0 z-50 flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/90 px-4 backdrop-blur-xl md:hidden">
                <BrandMark />
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={handleForceUpdate}
                        disabled={isRefreshing}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] disabled:opacity-60"
                        title="Refresh and update app"
                        aria-label="Refresh and update app"
                    >
                        <svg
                            className={`h-[17px] w-[17px] ${isRefreshing ? 'animate-spin' : ''}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                    </button>
                    <button
                        type="button"
                        onClick={() => window.dispatchEvent(new Event('infinwork:command'))}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
                        aria-label="Open command palette"
                    >
                        <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
                        </svg>
                    </button>
                    <button
                        type="button"
                        onClick={() => applyTheme(theme === 'light' ? 'dark' : 'light')}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
                        title="Toggle theme"
                        aria-label="Toggle theme"
                    >
                        {theme === 'light' ? (
                            <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                            </svg>
                        ) : (
                            <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364 6.364l-1.414-1.414M7.05 7.05 5.636 5.636m12.728 0L16.95 7.05M7.05 16.95l-1.414 1.414M12 8a4 4 0 100 8 4 4 0 000-8z" />
                            </svg>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsOpen(true)}
                        aria-label="Open navigation menu"
                        aria-expanded={isOpen}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
                    >
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    </button>
                </div>
            </header>

            {/* Mobile Overlay */}
            {isOpen && (
                <div
                    className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-[2px] md:hidden"
                    onClick={() => setIsOpen(false)}
                />
            )}

            <aside
                className={`fixed left-0 top-0 z-[70] flex h-[100dvh] w-60 shrink-0 flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--surface)] px-3 py-4 transition-transform duration-200 ease-out md:sticky md:translate-x-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${
                    isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
                }`}
            >
                {/* Header */}
                <div className="mb-4 flex items-center justify-between px-2">
                    <BrandMark />
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={handleForceUpdate}
                            disabled={isRefreshing}
                            title="Refresh and update app"
                            aria-label="Refresh and update app"
                            className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] disabled:opacity-60 md:flex"
                        >
                            <svg
                                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            aria-label="Close navigation menu"
                            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] md:hidden"
                        >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>

                {/* Quick search / command palette */}
                <button
                    type="button"
                    onClick={() => {
                        setIsOpen(false);
                        window.dispatchEvent(new Event('infinwork:command'));
                    }}
                    className="mb-5 flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-[12.5px] text-[var(--muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--secondary)]"
                    aria-label="Open command palette"
                >
                    <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
                    </svg>
                    <span className="flex-1 text-left">Search...</span>
                    <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
                        ⌘K
                    </kbd>
                </button>

                {/* Grouped Navigation */}
                <nav className="flex-1 space-y-5" aria-label="Workspace navigation">
                    {NAV_GROUPS.map((group) => (
                        <div key={group.title}>
                            <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                                {group.title}
                            </p>
                            <div className="space-y-0.5">
                                {group.items.map(renderNavLink)}
                            </div>
                        </div>
                    ))}
                </nav>

                {/* Footer Controls */}
                <div className="mt-6 space-y-2 border-t border-[var(--border)] pt-3">
                    {renderNavLink(SETTINGS_ITEM)}

                    {/* Compact theme switcher */}
                    <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--background)] p-0.5">
                        <button
                            type="button"
                            onClick={() => applyTheme('light')}
                            aria-pressed={theme === 'light'}
                            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-md py-1.5 text-[11.5px] font-medium transition-all ${
                                theme === 'light'
                                    ? 'bg-[var(--surface)] text-[var(--foreground)] shadow-[var(--shadow-sm)]'
                                    : 'text-[var(--muted)] hover:text-[var(--foreground)]'
                            }`}
                        >
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364 6.364l-1.414-1.414M7.05 7.05 5.636 5.636m12.728 0L16.95 7.05M7.05 16.95l-1.414 1.414M12 8a4 4 0 100 8 4 4 0 000-8z" />
                            </svg>
                            Light
                        </button>
                        <button
                            type="button"
                            onClick={() => applyTheme('dark')}
                            aria-pressed={theme === 'dark'}
                            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-md py-1.5 text-[11.5px] font-medium transition-all ${
                                theme === 'dark'
                                    ? 'bg-[var(--surface-2)] text-[var(--foreground)] shadow-[var(--shadow-sm)]'
                                    : 'text-[var(--muted)] hover:text-[var(--foreground)]'
                            }`}
                        >
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                            </svg>
                            Dark
                        </button>
                    </div>

                    {/* Account row */}
                    <div className="pt-1">
                        {status === 'loading' ? (
                            <div className="h-10 w-full animate-pulse rounded-lg bg-[var(--surface-2)]" />
                        ) : session ? (
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-2">
                                <Link href="/profile" className="flex min-w-0 flex-1 items-center gap-2.5">
                                    {session.user?.image ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={session.user.image}
                                            alt=""
                                            className="h-7 w-7 shrink-0 rounded-full border border-[var(--border)] object-cover"
                                        />
                                    ) : (
                                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-xs font-semibold text-[var(--foreground)]">
                                            {(userProfile.username || session.user?.name || session.user?.email || 'U')[0].toUpperCase()}
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <p className="truncate text-[12.5px] font-medium text-[var(--foreground)]">
                                            {userProfile.username || session.user?.name || 'User'}
                                        </p>
                                    </div>
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => {
                                        clearAllCache();
                                        signOut();
                                    }}
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
                                    title="Sign out"
                                    aria-label="Sign out"
                                >
                                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                    </svg>
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => signIn('google')}
                                className="app-btn-primary w-full py-2"
                            >
                                Sign in
                            </button>
                        )}
                    </div>
                </div>
            </aside>
            <MobileNav />
        </>
    );
}
