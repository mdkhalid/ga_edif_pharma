'use client';

import { ApiError } from '@medichain/api-client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { register } from '@/features/auth/api';
import { FieldMessage } from '@/features/auth/components/field-message';
import { fieldErrorsFromApi } from '@/features/auth/form-helpers';
import { fieldErrors, registerSchema } from '@/features/auth/schemas';

/**
 * Registration.
 *
 * On success the account exists but is `PENDING_VERIFICATION`, so the user is sent
 * to the verification screen rather than to the app. The verification screen issues
 * the code — registration itself does not, so a dropped response never leaves a
 * user with an account they cannot activate.
 */
export default function RegisterPage() {
  const router = useRouter();
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const data = new FormData(event.currentTarget);
    const parsed = registerSchema.safeParse({
      fullName: String(data.get('fullName') ?? ''),
      email: String(data.get('email') ?? ''),
      password: String(data.get('password') ?? ''),
      tenantCode: String(data.get('tenantCode') ?? ''),
    });

    if (!parsed.success) {
      setFieldError(fieldErrors(parsed.error));
      return;
    }

    setFieldError({});
    setSubmitting(true);

    try {
      await register(parsed.data);
      router.push(`/verify?identifier=${encodeURIComponent(parsed.data.email)}`);
    } catch (error) {
      if (error instanceof ApiError) {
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
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-white">Create your account</h1>
            <p className="mt-1 text-sm text-slate-400">
              Join MediChain — it's free to get started
            </p>
          </div>
        </div>

        {/* Card body */}
        <div className="px-8 py-8">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Full name */}
            <div>
              <label htmlFor="fullName" className="block text-sm font-medium text-slate-700 mb-1.5">
                Full name
              </label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                autoComplete="name"
                autoFocus
                placeholder="John Doe"
                className={`w-full px-4 py-3 rounded-lg border transition-all ${
                  fieldError['fullName']
                    ? 'border-red-300 bg-red-50 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 bg-slate-50 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'
                } focus:outline-none`}
                aria-describedby={fieldError['fullName'] === undefined ? undefined : 'fullName-error'}
              />
              <FieldMessage id="fullName-error" message={fieldError['fullName']} />
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1.5">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className={`w-full px-4 py-3 rounded-lg border transition-all ${
                  fieldError['email']
                    ? 'border-red-300 bg-red-50 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 bg-slate-50 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'
                } focus:outline-none`}
                aria-describedby={fieldError['email'] === undefined ? undefined : 'email-error'}
              />
              <FieldMessage id="email-error" message={fieldError['email']} />
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder="••••••••"
                className={`w-full px-4 py-3 rounded-lg border transition-all ${
                  fieldError['password']
                    ? 'border-red-300 bg-red-50 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 bg-slate-50 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'
                } focus:outline-none`}
                aria-describedby={fieldError['password'] === undefined ? undefined : 'password-error'}
              />
              <p className="mt-1.5 text-xs text-slate-500">
                At least 12 characters. A short phrase of a few words is stronger and easier to remember.
              </p>
              <FieldMessage id="password-error" message={fieldError['password']} />
            </div>

            {/* Tenant code (optional) */}
            <div>
              <label htmlFor="tenantCode" className="block text-sm font-medium text-slate-700 mb-1.5">
                Pharma company code <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="tenantCode"
                name="tenantCode"
                type="text"
                placeholder="SUNRISE"
                className={`w-full px-4 py-3 rounded-lg border transition-all ${
                  fieldError['tenantCode']
                    ? 'border-red-300 bg-red-50 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 bg-slate-50 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'
                } focus:outline-none`}
                aria-describedby={fieldError['tenantCode'] === undefined ? undefined : 'tenantCode-error'}
              />
              <FieldMessage id="tenantCode-error" message={fieldError['tenantCode']} />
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
                  Creating account...
                </>
              ) : (
                <>
                  Create account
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

          {/* Login link */}
          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-cyan-600 hover:text-cyan-700">
              Sign in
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