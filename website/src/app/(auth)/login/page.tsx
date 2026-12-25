'use client';

import { ApiError } from '@medichain/api-client';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  Input,
  Label,
  PageHeader,
} from '@medichain/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { login } from '@/features/auth/api';
import { FieldMessage } from '@/features/auth/components/field-message';
import { fieldErrorsFromApi } from '@/features/auth/form-helpers';
import { fieldErrors, loginSchema } from '@/features/auth/schemas';

/**
 * Sign-in.
 *
 * A client component: it sends credentials to the BFF, which is what sets the
 * refresh cookie. The access token it gets back goes into the in-memory store.
 *
 * `next` is read from `window.location` inside the submit handler rather than with
 * `useSearchParams()`. The hook forces the route into a Suspense boundary just to
 * read one query parameter, and this page has nothing to stream.
 */
export default function LoginPage() {
  const router = useRouter();
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const data = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      identifier: String(data.get('identifier') ?? ''),
      password: String(data.get('password') ?? ''),
    });

    if (!parsed.success) {
      setFieldError(fieldErrors(parsed.error));
      return;
    }

    setFieldError({});
    setSubmitting(true);

    try {
      const outcome = await login(parsed.data);

      // Buyers are exempt from MFA, so this should not occur; surface it as a
      // form error rather than navigating as if a session existed.
      if (outcome.mfaRequired) {
        setFormError('This account requires two-factor authentication.');
        return;
      }

      const next = new URLSearchParams(window.location.search).get('next');
      router.replace(next ?? '/dashboard');
    } catch (error) {
      if (error instanceof ApiError) {
        // A registered-but-unverified account is a normal, expected state, not a
        // failure: send the user to the verification screen with the identifier
        // already filled in.
        if (error.requiresVerification) {
          router.push(`/verify?identifier=${encodeURIComponent(parsed.data.identifier)}`);
          return;
        }

        const mapped = fieldErrorsFromApi(error);
        setFieldError(mapped);
        if (Object.keys(mapped).length === 0) setFormError(error.message);
      } else {
        setFormError('Something went wrong. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full">
      <Card variant="elevated" size="lg" className="w-full">
        <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-brand-50 text-brand-700">
          <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1"
            />
          </svg>
        </span>

        <PageHeader
          title="Welcome back"
          description="Sign in to your MediChain account"
          className="mb-6"
        />

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Email/phone field */}
          <div className="space-y-1.5">
            <Label htmlFor="identifier">Email or phone</Label>
            <Input
              id="identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              autoFocus
              placeholder="you@example.com"
              invalid={fieldError['identifier'] !== undefined}
              aria-describedby={
                fieldError['identifier'] === undefined ? undefined : 'identifier-error'
              }
            />
            <FieldMessage id="identifier-error" message={fieldError['identifier']} />
          </div>

          {/* Password field */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-sm font-medium text-brand-700 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              invalid={fieldError['password'] !== undefined}
              aria-describedby={
                fieldError['password'] === undefined ? undefined : 'password-error'
              }
            />
            <FieldMessage id="password-error" message={fieldError['password']} />
          </div>

          {/* Form error */}
          {formError !== null && (
            <Alert
              variant="danger"
              icon={
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              }
            >
              <AlertTitle>We could not sign you in</AlertTitle>
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          {/* Submit button */}
          <Button type="submit" loading={submitting} className="w-full">
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        {/* Register link */}
        <p className="mt-6 text-center text-sm text-slate-600">
          Don’t have an account?{' '}
          <Link href="/register" className="font-medium text-brand-700 hover:underline">
            Create one now
          </Link>
        </p>
      </Card>

      {/* Back to home */}
      <p className="mt-6 text-center text-sm text-slate-500">
        <Link href="/" className="hover:text-slate-700">
          ← Back to home
        </Link>
      </p>
    </div>
  );
}
