import { Badge, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import Link from 'next/link';

/**
 * Public landing page.
 *
 * A server component: nothing here depends on the session, and rendering it on the
 * server keeps it indexable and fast on first paint.
 *
 * The page describes only what the platform actually does — ordering from a
 * distributor, finding a product by brand or by salt composition, and tracking the
 * order afterwards. No figures are claimed, because none of them can be verified
 * from inside the app, and a marketing page that invents them is a liability.
 */

/**
 * Links that look like buttons.
 *
 * The `Button` primitive renders a real `<button>`, which is wrong for navigation:
 * a link has to stay a link, or the browser cannot open it in a new tab and the
 * keyboard does not announce it as a link. These carry the same visual weight as
 * the button variants instead.
 */
const PRIMARY_LINK =
  'inline-flex h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-700 px-5 text-sm font-medium text-white transition-colors hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';

const SECONDARY_LINK_ON_DARK =
  'inline-flex h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-white/10 px-5 text-sm font-medium text-white ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

const WORDMARK =
  'flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] bg-brand-700 text-sm font-bold text-white';

/** The three steps of an order, as the platform actually performs them. */
const STEPS = [
  {
    title: 'Match the product',
    description:
      'Find every brand that contains a given combination of salts, and find it even when the spelling is not quite right.',
    icon: (
      <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
        />
      </svg>
    ),
  },
  {
    title: 'Check what can ship',
    description:
      'Availability is tracked per batch with expiry, so what you see is what can be dispatched.',
    icon: (
      <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
        />
      </svg>
    ),
  },
  {
    title: 'Order and settle up',
    description:
      'Your credit position, invoices and order history, in one place.',
    icon: (
      <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
        />
      </svg>
    ),
  },
];

/** What the platform is honest about promising. */
const PROMISES = [
  {
    label: 'Encrypted sessions',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
        />
      </svg>
    ),
  },
  {
    label: 'Batch-level stock',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M13 10V3L4 14h7v7l9-11h-7z"
        />
      </svg>
    ),
  },
  {
    label: 'Prices per organisation',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
  },
];

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-white">
      {/* ---------------------------------------------------------------- Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
            <Link href="/" className="flex items-center gap-2.5">
              <span className={WORDMARK}>M</span>
              <span className="text-lg font-semibold tracking-tight text-slate-900">MediChain</span>
            </Link>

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

      {/* ------------------------------------------------------------------ Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-800 via-brand-900 to-slate-900">
        <div
          aria-hidden="true"
          className="absolute -top-32 -right-24 h-80 w-80 rounded-full bg-brand-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-40 -left-32 h-80 w-80 rounded-full bg-brand-400/20 blur-3xl"
        />

        <div className="relative mx-auto max-w-6xl px-6 py-20 lg:py-28">
          <div className="max-w-3xl">
            <Badge variant="brand" className="mb-6">
              Live catalogue available
            </Badge>

            <h1 className="text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
              Order medicines by brand{' '}
              <span className="text-brand-200">or by salt composition</span>
            </h1>

            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-brand-100">
              A live catalogue, batch-level availability and your order history — for
              distributors, wholesalers, pharmacies and hospitals.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/products" className={PRIMARY_LINK}>
                Browse the catalogue
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 7l5 5m0 0l-5 5m5-5H6"
                  />
                </svg>
              </Link>
              <Link href="/salt-search" className={SECONDARY_LINK_ON_DARK}>
                Search by salt
              </Link>
            </div>

            <ul className="mt-12 flex flex-col gap-3 text-sm text-brand-100 sm:flex-row sm:flex-wrap sm:gap-x-8">
              {PROMISES.map((promise) => (
                <li key={promise.label} className="flex items-center gap-2">
                  <span className="text-brand-300">{promise.icon}</span>
                  {promise.label}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- How it works */}
      <section className="bg-slate-50 py-20 lg:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">
              How it works
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              From a salt name to a confirmed order
            </h2>
            <p className="mt-4 text-lg text-slate-600">
              Three steps, whether you know the brand or only what the product contains.
            </p>
          </div>

          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.title} className="h-full">
                <Card variant="hover-lift" size="lg" className="flex h-full flex-col">
                  <CardHeader>
                    <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-brand-50 text-brand-700">
                      {step.icon}
                    </span>
                    <CardTitle className="text-base">{step.title}</CardTitle>
                  </CardHeader>
                  <CardDescription className="leading-relaxed text-slate-600">
                    {step.description}
                  </CardDescription>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------ Closing CTA */}
      <section className="bg-white py-20">
        <div className="mx-auto max-w-5xl px-6">
          <div className="relative overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-brand-700 via-brand-800 to-brand-900 px-6 py-14 text-center sm:px-12">
            <div
              aria-hidden="true"
              className="absolute -top-28 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-brand-400/25 blur-3xl"
            />

            <div className="relative">
              <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Ready to streamline your pharma distribution?
              </h2>
              <p className="mx-auto mt-4 max-w-2xl text-lg text-brand-100">
                Create an account to browse live prices for your organisation, or search by
                salt composition to find the products you need.
              </p>

              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Link href="/register" className={PRIMARY_LINK}>
                  Create an account
                </Link>
                <Link href="/login" className={SECONDARY_LINK_ON_DARK}>
                  Sign in to your account
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2024 MediChain. All rights reserved.</p>

          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/products" className="font-medium text-slate-600 hover:text-brand-700">
              Catalogue
            </Link>
            <Link href="/salt-search" className="font-medium text-slate-600 hover:text-brand-700">
              Search by salt
            </Link>
            <Link href="/login" className="font-medium text-slate-600 hover:text-brand-700">
              Sign in
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
