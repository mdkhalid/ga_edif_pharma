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
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col">
      {/* Modern Header */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-lg border-b border-slate-200/50">
        <div className="mx-auto max-w-7xl px-6 py-4">
          <div className="flex items-center justify-between">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center shadow-lg shadow-cyan-500/25 group-hover:shadow-cyan-500/40 transition-all">
                <span className="text-white font-bold text-sm">M</span>
              </div>
              <span className="text-lg font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent">
                MediChain
              </span>
            </Link>

            {/* Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              <Link 
                href="/products" 
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-all"
              >
                Catalogue
              </Link>
              <Link 
                href="/salt-search" 
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-all"
              >
                Search by salt
              </Link>
              <Link 
                href="/login" 
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-all"
              >
                Sign in
              </Link>
              <Link 
                href="/register" 
                className="ml-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-teal-600 rounded-lg shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40 hover:translate-y-[-1px] transition-all"
              >
                Get Started
              </Link>
            </nav>

            {/* Mobile menu button */}
            <button className="md:hidden p-2 text-slate-600 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400">
        <div className="mx-auto max-w-7xl px-6 py-12">
          <div className="grid md:grid-cols-4 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center">
                  <span className="text-white font-bold text-sm">M</span>
                </div>
                <span className="text-lg font-bold text-white">MediChain</span>
              </div>
              <p className="text-sm text-slate-500 leading-relaxed">
                Modern pharma distribution platform for distributors, wholesalers, pharmacies and hospitals.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white mb-4">Product</h3>
              <ul className="space-y-2 text-sm">
                <li><Link href="/products" className="hover:text-cyan-400 transition-colors">Catalogue</Link></li>
                <li><Link href="/salt-search" className="hover:text-cyan-400 transition-colors">Salt Search</Link></li>
                <li><Link href="#" className="hover:text-cyan-400 transition-colors">Pricing</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white mb-4">Company</h3>
              <ul className="space-y-2 text-sm">
                <li><Link href="#" className="hover:text-cyan-400 transition-colors">About</Link></li>
                <li><Link href="#" className="hover:text-cyan-400 transition-colors">Contact</Link></li>
                <li><Link href="#" className="hover:text-cyan-400 transition-colors">Privacy</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white mb-4">Support</h3>
              <ul className="space-y-2 text-sm">
                <li><Link href="#" className="hover:text-cyan-400 transition-colors">Help Center</Link></li>
                <li><Link href="#" className="hover:text-cyan-400 transition-colors">Documentation</Link></li>
                <li><Link href="#" className="hover:text-cyan-400 transition-colors">Status</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-8 pt-8 border-t border-slate-800 text-sm text-slate-500">
            © 2024 MediChain. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}