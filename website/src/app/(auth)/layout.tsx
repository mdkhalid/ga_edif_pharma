import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Layout for the authentication screens.
 *
 * A route group, so these pages share a centred, chrome-free layout without
 * inheriting the authenticated shell's guard or navigation. The URL is unaffected
 * by the parentheses.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-6 py-4">
          <Link href="/" className="flex items-center gap-2 w-fit group">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center shadow-lg shadow-cyan-500/25 group-hover:shadow-cyan-500/40 transition-all">
              <span className="text-white font-bold text-sm">M</span>
            </div>
            <span className="text-lg font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent">
              MediChain
            </span>
          </Link>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          {children}
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="mx-auto max-w-7xl px-6 text-center text-sm text-slate-500">
          © 2024 MediChain. All rights reserved.
        </div>
      </footer>
    </div>
  );
}