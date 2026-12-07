'use client';

import { ApiError } from '@medichain/api-client';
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
    <div className="w-full max-w-md mx-auto">
      {/* Card */}
      <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
        {/* Card header with gradient */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-8 py-8 relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(8,145,178,0.2),_transparent_50%)]" />
          <div className="relative">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center shadow-lg shadow-cyan-500/25 mb-4">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-white">Welcome back</h1>
            <p className="mt-1 text-sm text-slate-400">
              Sign in to your MediChain account
            </p>
          </div>
        </div>

        {/* Card body */}
        <div className="px-8 py-8">
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Email/phone field */}
            <div>
              <label htmlFor="identifier" className="block text-sm font-medium text-slate-700 mb-1.5">
                Email or phone
              </label>
              <input
                id="identifier"
                name="identifier"
                type="text"
                autoComplete="username"
                autoFocus
                placeholder="you@example.com"
                className={`w-full px-4 py-3 rounded-lg border transition-all ${
                  fieldError['identifier']
                    ? 'border-red-300 bg-red-50 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 bg-slate-50 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'
                } focus:outline-none`}
                aria-describedby={fieldError['identifier'] === undefined ? undefined : 'identifier-error'}
              />
              <FieldMessage id="identifier-error" message={fieldError['identifier']} />
            </div>

            {/* Password field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-sm font-medium text-cyan-600 hover:text-cyan-700"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                className={`w-full px-4 py-3 rounded-lg border transition-all ${
                  fieldError['password']
                    ? 'border-red-300 bg-red-50 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 bg-slate-50 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'
                } focus:outline-none`}
                aria-describedby={fieldError['password'] === undefined ? undefined : 'password-error'}
              />
              <FieldMessage id="password-error" message={fieldError['password']} />
            </div>

            {/* Form error */}
            {formError !== null && (
              <div className="flex items-start gap-3 p-4 rounded-lg bg-red-50 border border-red-200">
                <svg className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p role="alert" className="text-sm text-red-700">
                  {formError}
                </p>
              </div>
            )}

            {/* Submit button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-gradient-to-r from-cyan-500 to-teal-600 text-white font-semibold shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40 hover:translate-y-[-1px] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:translate-y-0"
            >
              {submitting ? (
                <>
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="mt-6 flex items-center gap-4">
            <div className="flex-1 h-px bg-slate-200" />
            <span className="text-sm text-slate-400">or</span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          {/* Register link */}
          <p className="mt-6 text-center text-sm text-slate-600">
            Don't have an account?{' '}
            <Link href="/register" className="font-semibold text-cyan-600 hover:text-cyan-700">
              Create one now
            </Link>
          </p>
        </div>
      </div>

      {/* Back to home */}
      <p className="mt-6 text-center text-sm text-slate-500">
        <Link href="/" className="hover:text-slate-700 transition-colors">
          ← Back to home
        </Link>
      </p>
    </div>
  );
}