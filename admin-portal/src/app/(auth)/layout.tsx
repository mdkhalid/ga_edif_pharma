import type { ReactNode } from 'react';

/** Layout for the staff sign-in screen: centred, with no shell or navigation. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-slate-50">
      {/* Background decoration */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-50 via-white to-brand-50"
      />

      {/* Main content */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">{children}</div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 py-6 text-center text-sm text-slate-500">
        © 2024 MediChain · Admin Portal
      </footer>
    </div>
  );
}
