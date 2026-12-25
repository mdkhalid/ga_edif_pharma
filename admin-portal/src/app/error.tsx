'use client';

import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@medichain/ui';

/**
 * Route-level error boundary. The message is not rendered — it is a server internal
 * — and the digest is shown instead, because that is the value in the server log.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg items-center px-6">
      <Card variant="elevated" className="w-full">
        <CardHeader>
          <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700">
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
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </span>
          <CardTitle>Something went wrong</CardTitle>
          <CardDescription>
            The page could not be loaded. Try again — if it keeps failing, quote the reference below
            to the platform team.
          </CardDescription>
        </CardHeader>

        {error.digest !== undefined && (
          <Alert variant="danger" className="mb-4">
            <AlertDescription className="font-mono text-xs">
              Reference: {error.digest}
            </AlertDescription>
          </Alert>
        )}

        <Button onClick={reset}>Try again</Button>
      </Card>
    </main>
  );
}
