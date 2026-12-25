import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Layout for the authentication screens.
 *
 * A route group, so these pages share a centred, chrome-free layout without
 * inheriting the authenticated shell's guard or navigation. The URL is unaffected
 * by the parentheses.
 *
 * The background is tinted with the brand ramp rather than left as a flat grey, so
 * the sign-in screen reads as part of the product rather than a separate, plainer
 * website.
 */

const WORDMARK =
  'flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] bg-brand-700 text-sm font-bold text-white';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-slate-50">
      {/* Brand tint behind the card. Decorative only. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-gradient-to-b from-brand-50 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-brand-200/40 blur-3xl"
      />

      {/* ---------------------------------------------------------------- Header */}
      <header className="relative">
        <div className="mx-auto flex max-w-6xl justify-center px-6 py-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className={WORDMARK}>M</span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">MediChain</span>
          </Link>
        </div>
      </header>

      {/* ---------------------------------------------------------- Main content */}
      <main className="relative flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-md">{children}</div>
      </main>

      {/* ---------------------------------------------------------------- Footer */}
      <footer className="relative border-t border-slate-200 bg-white/70">
        <div className="mx-auto max-w-6xl px-6 py-5 text-center text-sm text-slate-500">
          © 2024 MediChain. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
