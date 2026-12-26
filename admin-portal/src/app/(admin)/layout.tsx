'use client';

import { Capability } from '@medichain/shared-types';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { logout } from '@/features/auth/api';
import { useAuth } from '@/features/auth/use-auth';
import { usePermission } from '@/features/auth/use-permission';

/**
 * The back-office shell, with role-aware navigation.
 *
 * ## What "RBAC-aware" means here, and what it does not
 *
 * Each nav entry declares the capability it needs. The shell renders only the
 * entries the signed-in user holds, so a finance user does not see an inventory
 * link that would 403 the moment they clicked it.
 *
 * It is **not** access control. Every route is authorised by the API on every
 * request, and a user who types the URL directly is refused server-side. Hiding a
 * link is courtesy; the 403 is the control.
 *
 * Entries are limited to modules that exist. A nav full of links to 404s is worse
 * than a short nav, and Phase 1 fills the rest in.
 */

interface NavItem {
  readonly href: string;
  readonly label: string;
  /** SVG path data for a 24×24 outline icon. */
  readonly iconPath: string;
  /** `null` for entries every authenticated staff member may see; an array for
   * a screen with tabs guarded by different capabilities. */
  readonly capability: Capability | Capability[] | null;
}

/** One icon shape for every nav entry; the path is the only thing that varies. */
function NavIcon({ d }: { readonly d: string }) {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
    </svg>
  );
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    iconPath:
      'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
    capability: null,
  },
  {
    href: '/onboarding',
    label: 'Onboarding',
    iconPath:
      'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z',
    capability: Capability.ONBOARDING_READ,
  },
  {
    href: '/catalog',
    label: 'Catalogue',
    iconPath: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
    capability: Capability.CATALOG_READ,
  },
  {
    href: '/schemes',
    label: 'Schemes',
    iconPath:
      'M7 7h.01M7 3h5a1 1 0 01.707.293l7 7a1 1 0 010 1.414l-6.586 6.586a1 1 0 01-1.414 0l-7-7A1 1 0 013 12V7a4 4 0 014-4z',
    capability: Capability.SCHEME_WRITE,
  },
  {
    href: '/price-lists',
    label: 'Price lists',
    iconPath: 'M4 6h16M4 10h16M4 14h16M4 18h16',
    capability: Capability.PRICING_READ,
  },
  {
    href: '/pricing',
    label: 'Pricing simulator',
    iconPath:
      'M9 7h6m-6 4h.01M9 15h.01M13 11h.01M13 15h.01M15 21H9a2 2 0 01-2-2V5a2 2 0 012-2h6a2 2 0 012 2v14a2 2 0 01-2 2z',
    capability: Capability.PRICING_READ,
  },
  {
    href: '/stock',
    label: 'Stock',
    iconPath: 'M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-14 0h14',
    capability: Capability.INVENTORY_READ,
  },
  {
    href: '/credit',
    label: 'Credit',
    iconPath:
      'M3 10h18M7 15h5m-9 3h18a2 2 0 002-2V8a2 2 0 00-2-2H3a2 2 0 00-2 2v8a2 2 0 002 2z',
    capability: Capability.CREDIT_READ,
  },
  {
    href: '/invoices',
    label: 'Invoices',
    iconPath:
      'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    capability: Capability.INVOICE_READ,
  },
  {
    href: '/payments',
    label: 'Payments',
    iconPath:
      'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z',
    capability: Capability.PAYMENT_READ,
  },
  {
    href: '/prescriptions',
    label: 'Prescriptions',
    iconPath:
      'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    capability: Capability.PRESCRIPTION_READ,
  },
  {
    href: '/orders',
    label: 'Orders',
    iconPath:
      'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2',
    capability: Capability.ORDER_READ,
  },
  {
    href: '/audit',
    label: 'Audit trail',
    iconPath:
      'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
    capability: Capability.AUDIT_READ,
  },
  {
    href: '/reports',
    label: 'Reports',
    iconPath:
      'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
    capability: Capability.REPORT_READ,
  },
  {
    href: '/returns',
    label: 'Returns',
    iconPath: 'M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6',
    capability: Capability.RETURN_READ,
  },
  {
    href: '/logistics',
    label: 'Logistics',
    iconPath:
      'M9 17a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0zM13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1',
    capability: Capability.LOGISTICS_READ,
  },
  {
    href: '/support',
    label: 'Support',
    iconPath:
      'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    capability: Capability.SUPPORT_MANAGE,
  },
  {
    href: '/jobs',
    label: 'Jobs',
    iconPath: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    capability: Capability.JOB_MANAGE,
  },
  {
    href: '/users',
    label: 'Users & roles',
    iconPath:
      'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
    capability: [Capability.USER_READ, Capability.ROLE_READ],
  },
  {
    href: '/notifications/templates',
    label: 'Notifications',
    iconPath:
      'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
    capability: Capability.SETTINGS_READ,
  },
  {
    href: '/settings',
    label: 'Settings',
    iconPath:
      'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
    capability: Capability.SETTINGS_READ,
  },
];

/**
 * The top-bar title for the current route.
 *
 * The nav label when the route is in the visible nav, and otherwise the last
 * path segment, humanised. Falling back to the literal string "Dashboard" —
 * which is what this did — told a tenant admin who typed `/schemes` that they
 * were on the dashboard while the page body said "Schemes", on a screen whose
 * only other signal was a 403.
 */
function titleForPath(pathname: string, visible: readonly NavItem[]): string {
  const match = visible.find((item) => pathname.startsWith(item.href));
  if (match !== undefined) return match.label;

  const segment = pathname.split('/').filter(Boolean).pop();
  if (segment === undefined) return 'Dashboard';
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, user } = useAuth();
  const { can, canAny } = usePermission();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (status === 'anonymous') router.replace('/login');
  }, [status, router]);

  // Close sidebar on route change (mobile)
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  // `unknown` renders a skeleton rather than redirecting: the session is still being
  // resolved, and bouncing on "unknown" would sign out every reload.
  if (status !== 'authenticated' || user === null) {
    return (
      <div className="flex min-h-dvh bg-slate-50">
        <div className="w-64 bg-slate-900 animate-pulse" />
        <div className="flex-1 p-8 space-y-4">
          <div className="h-8 w-64 bg-slate-200 rounded-lg animate-pulse" />
          <div className="h-64 bg-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  const visible = NAV_ITEMS.filter((item) => {
    if (item.capability === null) return true;
    return Array.isArray(item.capability)
      ? canAny(item.capability)
      : can(item.capability);
  });

  return (
    <div className="flex min-h-dvh bg-slate-50">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-gradient-to-b from-slate-900 to-slate-800 shadow-2xl transform transition-transform duration-300 md:translate-x-0 md:static md:shadow-none ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="px-6 py-5 border-b border-slate-700/50">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-lg shadow-brand-500/25 group-hover:shadow-brand-500/40 transition-all">
                <span className="text-white font-bold">M</span>
              </div>
              <div>
                <div className="text-white font-bold text-sm leading-tight">MediChain</div>
                <div className="text-slate-400 text-xs">Admin Portal</div>
              </div>
            </Link>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 overflow-y-auto">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-3 mb-2">
              Main
            </div>
            <div className="space-y-1">
              {visible.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                      active
                        ? 'bg-brand-500/20 text-brand-300 shadow-lg shadow-brand-500/10'
                        : 'text-slate-400 hover:bg-slate-700/50 hover:text-white'
                    }`}
                  >
                    <span className={active ? 'text-brand-300' : 'text-slate-500'}>
                      <NavIcon d={item.iconPath} />
                    </span>
                    {item.label}
                    {active && (
                      <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-400" />
                    )}
                  </Link>
                );
              })}
            </div>
          </nav>

          {/* User info */}
          <div className="px-4 py-4 border-t border-slate-700/50">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-white font-semibold text-sm">
                {user.fullName?.charAt(0) || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">{user.fullName}</p>
                <p className="text-xs text-slate-400 truncate">
                  {user.roles.join(', ') || 'No role'}
                </p>
              </div>
              <button
                onClick={() => {
                  void logout().then(() => router.replace('/login'));
                }}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-all"
                title="Sign out"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top header */}
        <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-lg border-b border-slate-200/50">
          <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-4">
            {/* Mobile menu button */}
            <button
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-2 text-slate-600 hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-all"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {/* Page title */}
            <div className="hidden md:block">
              <h1 className="text-lg font-semibold text-slate-900">
                {titleForPath(pathname, visible)}
              </h1>
            </div>

            {/* Right side actions */}
            <div className="flex items-center gap-3">
              {/* Search */}
              <div className="hidden sm:flex items-center gap-2 px-3 py-2 bg-slate-100 rounded-lg text-sm text-slate-500 w-64" aria-label="Search (⌘K to focus)">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <span>Search...</span>
                <kbd className="ml-auto px-1.5 py-0.5 text-xs bg-white rounded border border-slate-200 text-slate-400">⌘K</kbd>
              </div>

              {/* Notifications */}
              <button className="relative p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all" aria-label="Notifications" title="Notifications">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                <span className="absolute top-1 right-1 w-2 h-2 bg-brand-500 rounded-full" />
              </button>

              {/* User avatar */}
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-white font-semibold text-sm cursor-pointer hover:shadow-lg hover:shadow-brand-500/25 transition-all">
                {user.fullName?.charAt(0) || 'U'}
              </div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}