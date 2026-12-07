import type { ReactNode } from 'react';

/** Layout for the staff sign-in screen: centred, with no shell or navigation. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      {/* Background decoration */}
      <div className="fixed inset-0 bg-gradient-to-br from-slate-50 via-white to-cyan-50/30 pointer-events-none" />

      {/* Main content */}
      <main className="flex-1 flex items-center justify-center px-6 py-12 relative z-10">
        <div className="w-full max-w-md">
          {children}
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 py-6 text-center text-sm text-slate-500">
        © 2024 MediChain · Admin Portal
      </footer>
    </div>
  );
}