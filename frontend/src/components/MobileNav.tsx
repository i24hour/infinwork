'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
    {
        href: '/workers',
        label: 'Workers',
        icon: (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zM8 11c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5z" />
        ),
    },
    {
        href: '/itime',
        label: 'iTime',
        icon: (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M12 7v5l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" />
        ),
    },
    {
        href: '/ichain',
        label: 'Chain',
        icon: (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M13.828 10.172a4 4 0 010 5.656l-2 2a4 4 0 01-5.656-5.656l1-1m7.656-3.656a4 4 0 00-5.656 0l-2 2a4 4 0 005.656 5.656l1-1" />
        ),
    },
    {
        href: '/ideas',
        label: 'Ideas',
        icon: (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M9.663 17h4.674M12 3a6 6 0 00-3.6 10.8c.5.4.8 1 .8 1.7V17h5.6v-1.5c0-.7.3-1.3.8-1.7A6 6 0 0012 3z" />
        ),
    },
    {
        href: '/sf-tracker',
        label: 'SF',
        icon: (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        ),
    },
];

export function MobileNav() {
    const pathname = usePathname();

    return (
        <nav
            className="fixed inset-x-0 bottom-0 z-[80] border-t border-[var(--border)] bg-[var(--surface)]/92 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl md:hidden"
            aria-label="Primary navigation"
        >
            <div className="mx-auto flex max-w-lg items-stretch justify-between gap-1">
                {ITEMS.map((item) => {
                    const active =
                        pathname === item.href ||
                        (item.href !== '/' && pathname.startsWith(`${item.href}/`));
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            prefetch
                            aria-current={active ? 'page' : undefined}
                            className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-1 transition-colors ${
                                active
                                    ? 'text-[var(--foreground)]'
                                    : 'text-[var(--muted)] hover:text-[var(--secondary)]'
                            }`}
                        >
                            <span
                                className={`flex h-7 w-10 items-center justify-center rounded-md transition-colors ${
                                    active
                                        ? 'bg-[var(--surface-2)] text-[var(--accent-strong)]'
                                        : 'bg-transparent'
                                }`}
                            >
                                <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    {item.icon}
                                </svg>
                            </span>
                            <span className="truncate text-[10px] font-medium">
                                {item.label}
                            </span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}
