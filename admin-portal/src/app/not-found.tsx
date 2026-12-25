import { EmptyState } from '@medichain/ui';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg items-center px-6">
      <EmptyState
        className="w-full"
        icon={
          <svg
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        }
        title="Page not found"
        description="That screen does not exist, or your role does not have access to it."
        action={
          <Link href="/dashboard" className="text-sm font-medium text-brand-700 hover:underline">
            Back to the dashboard
          </Link>
        }
      />
    </main>
  );
}
