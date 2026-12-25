'use client';

import { Button } from '@medichain/ui';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { logout } from '@/features/auth/api';
import { useAuth } from '@/features/auth/use-auth';

/**
 * The authenticated shell.
 *
 * ## Two layers of protection, one of which matters
 *
 * `proxy.ts` redirects when the refresh cookie is missing, and this component
 * redirects again when the session has resolved to `anonymous` — which is the case
 * the proxy cannot see, because a cookie can be present and its session dead.
 *
 * Neither is access control. The API refuses every protected request on its own, and
 * that is what actually protects the data; this is here so a signed-out user gets a
 * sign-in page instead of a shell full of failed requests.
 *
 * `status === 'unknown'` renders a skeleton rather than redirecting: the session is
 * still being resolved, and redirecting on "unknown" would bounce every reload of a
 * signed-in user to the login page.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, user } = useAuth();

  const navItems = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/products', label: 'Catalogue' },
    { href: '/cart', label: 'Cart' },
    { href: '/salt-search', label: 'Search by salt' },
    { href: '/orders', label: 'Orders' },
    { href: '/shipments', label: 'Shipments' },
    { href: '/returns', label: 'Returns' },
    { href: '/support', label: 'Support' },
  ];

  useEffect(() => {
    if (status === 'anonymous') {
      router.replace('/login');
    }
  }, [status, router]);

  if (status !== 'authenticated' || user === null) {
    return (
      <div className="mx-auto max-w-6xl space-y-3 px-6 py-16">
        <div className="h-6 w-48 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-72 animate-pulse rounded bg-slate-200" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <div className="flex min-w-0 items-baseline gap-6">
            <Link
              href="/dashboard"
              className="shrink-0 text-base font-bold tracking-tight text-brand-700"
            >
              MediChain
            </Link>
            <nav className="flex min-w-0 gap-1 overflow-x-auto text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {navItems.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + '/');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={
                      active
                        ? 'whitespace-nowrap rounded-md bg-brand-50 px-3 py-1.5 font-medium text-brand-700'
                        : 'whitespace-nowrap rounded-md px-3 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden text-sm text-slate-500 sm:inline">{user.fullName}</span>
            <Button
              size="sm"
              variant="secondary"
              className="whitespace-nowrap"
              onClick={() => {
                void logout().then(() => router.replace('/login'));
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
