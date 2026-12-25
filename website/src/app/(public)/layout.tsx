import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Layout for the public, crawlable pages.
 *
 * Server-rendered by default: buyers search for things like "Paracetamol 500mg
 * supplier" on the open web, so the landing and account pages need to be indexable
 * and fast on first paint.
 *
 * The catalogue and salt search are linked from this header but are **not** public.
 * The API authorises them with a capability and prices them per organisation, so an
 * anonymous visitor who follows either link lands on the sign-in page with the
 * destination preserved. That is the intended funnel: this header advertises what is
 * behind the wall, rather than pretending it is open.
 */

const WORDMARK =
  'flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] bg-brand-700 text-sm font-bold text-white';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      {/* ---------------------------------------------------------------- Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
            {/* Wordmark */}
            <Link href="/" className="flex items-center gap-2.5">
              <span className={WORDMARK}>M</span>
              <span className="text-lg font-semibold tracking-tight text-slate-900">MediChain</span>
            </Link>

            {/*
              The navigation wraps onto a second row on a narrow screen rather than
              hiding behind a menu button: a disclosure that needs JavaScript to open
              is a worse experience than a header that is simply two rows tall.
            */}
            <nav aria-label="Main" className="flex flex-wrap items-center gap-1 text-sm">
              <Link
                href="/products"
                className="rounded-[var(--radius-control)] px-3 py-2 font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                Catalogue
              </Link>
              <Link
                href="/salt-search"
                className="rounded-[var(--radius-control)] px-3 py-2 font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                Search by salt
              </Link>
              <Link
                href="/login"
                className="rounded-[var(--radius-control)] px-3 py-2 font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center rounded-[var(--radius-control)] bg-brand-700 px-4 font-medium text-white transition-colors hover:bg-brand-800"
              >
                Get started
              </Link>
            </nav>
          </div>
        </div>
      </header>

      {/* ---------------------------------------------------------- Main content */}
      <main className="flex-1">{children}</main>

      {/* ---------------------------------------------------------------- Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <div className="flex items-center gap-2.5">
                <span className={WORDMARK}>M</span>
                <span className="text-lg font-semibold tracking-tight text-slate-900">
                  MediChain
                </span>
              </div>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-500">
                Modern pharma distribution platform for distributors, wholesalers, pharmacies
                and hospitals.
              </p>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-slate-900">Catalogue</h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li>
                  <Link href="/products" className="hover:text-brand-700">
                    Browse products
                  </Link>
                </li>
                <li>
                  <Link href="/salt-search" className="hover:text-brand-700">
                    Search by salt
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-slate-900">Account</h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li>
                  <Link href="/login" className="hover:text-brand-700">
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link href="/register" className="hover:text-brand-700">
                    Create an account
                  </Link>
                </li>
                <li>
                  <Link href="/forgot-password" className="hover:text-brand-700">
                    Reset your password
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <p className="mt-8 border-t border-slate-200 pt-6 text-sm text-slate-500">
            © 2024 MediChain. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
