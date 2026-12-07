'use client';

import { ApiError } from '@medichain/api-client';
import type { MfaSetupResult } from '@medichain/shared-types';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { login, mfaConfirm, mfaLogin, mfaSetup, type LoginOutcome } from '@/features/auth/api';
import { FieldMessage } from '@/features/auth/components/field-message';
import { fieldErrorsFromApi } from '@/features/auth/form-helpers';
import { fieldErrors, loginSchema, mfaCodeSchema } from '@/features/auth/schemas';

/**
 * Staff sign-in.
 *
 * There is no "create an account" or "forgot password" link: staff accounts are
 * provisioned, and a self-service reset for a back-office account is a larger
 * security decision than it looks.
 *
 * Three steps, driven by the `SignInResult` union rather than by guesswork:
 *
 * 1. **password** — credentials go to the BFF; either a session is issued or an
 *    MFA challenge comes back.
 * 2. **enrol** — first sign-in for a staff account: fetch the pending TOTP
 *    secret, show it for manual entry into an authenticator app, confirm with a
 *    code, then display recovery codes exactly once.
 * 3. **code** — subsequent sign-ins: a TOTP or recovery code redeems the
 *    challenge and the BFF sets the refresh cookie.
 *
 * The secret is rendered as base32 text and an `otpauth://` URI rather than a
 * QR image: no third party may see the secret, and adding a QR encoder is a
 * deliberate dependency decision, not a requirement for enrolment to work —
 * every authenticator app supports manual entry.
 */

type Step =
  | { name: 'password' }
  | { name: 'enrol'; mfaToken: string; setup: MfaSetupResult }
  | { name: 'code'; mfaToken: string };

export default function AdminLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: 'password' });
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<readonly string[] | null>(null);

  function reportError(error: unknown): void {
    if (error instanceof ApiError) {
      const mapped = fieldErrorsFromApi(error);
      setFieldError(mapped);
      if (Object.keys(mapped).length === 0) setFormError(error.message);
    } else {
      setFormError('Something went wrong. Try again.');
    }
  }

  async function handlePassword(event: FormEvent<HTMLFormElement>): Promise<void> {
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
      const outcome: LoginOutcome = await login(parsed.data);

      if (!outcome.mfaRequired) {
        router.replace('/dashboard');
        return;
      }

      if (outcome.mfaEnrollment) {
        const setup = await mfaSetup(outcome.mfaToken);
        setStep({ name: 'enrol', mfaToken: outcome.mfaToken, setup });
      } else {
        setStep({ name: 'code', mfaToken: outcome.mfaToken });
      }
    } catch (error) {
      reportError(error);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEnrol(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    if (step.name !== 'enrol') return;

    const data = new FormData(event.currentTarget);
    const parsed = mfaCodeSchema.safeParse(String(data.get('code') ?? ''));

    if (!parsed.success) {
      setFieldError({ code: parsed.error.issues[0]?.message ?? 'Enter your code.' });
      return;
    }

    setFieldError({});
    setSubmitting(true);

    try {
      const { recoveryCodes: codes } = await mfaConfirm(step.mfaToken, parsed.data);
      setRecoveryCodes(codes);
    } catch (error) {
      reportError(error);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCode(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    if (step.name !== 'code') return;

    const data = new FormData(event.currentTarget);
    const parsed = mfaCodeSchema.safeParse(String(data.get('code') ?? ''));

    if (!parsed.success) {
      setFieldError({ code: parsed.error.issues[0]?.message ?? 'Enter your code.' });
      return;
    }

    setFieldError({});
    setSubmitting(true);

    try {
      await mfaLogin(step.mfaToken, parsed.data);
      router.replace('/dashboard');
    } catch (error) {
      reportError(error);
    } finally {
      setSubmitting(false);
    }
  }

  function restart(): void {
    setStep({ name: 'password' });
    setFieldError({});
    setFormError(null);
    setRecoveryCodes(null);
  }

  // Recovery codes screen
  if (recoveryCodes !== null) {
    return (
      <div className="w-full max-w-md mx-auto">
        <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-8 py-8 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(8,145,178,0.2),_transparent_50%)]" />
            <div className="relative">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/25 mb-4">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-white">Save your recovery codes</h1>
              <p className="mt-1 text-sm text-slate-400">
                Each code can be used once in place of your authenticator app
              </p>
            </div>
          </div>

          <div className="px-8 py-8">
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 mb-6">
              <div className="flex items-start gap-3">
                <svg className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p className="text-sm text-amber-800">
                  They are shown only this once — store them somewhere safe before continuing.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-6">
              {recoveryCodes.map((code) => (
                <div
                  key={code}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-center font-mono text-sm text-slate-700"
                >
                  {code}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => router.replace('/dashboard')}
              className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-gradient-to-r from-cyan-500 to-teal-600 text-white font-semibold shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40 hover:translate-y-[-1px] transition-all"
            >
              Continue to dashboard
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // MFA enrollment screen
  if (step.name === 'enrol') {
    return (
      <div className="w-full max-w-md mx-auto">
        <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-8 py-8 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(8,145,178,0.2),_transparent_50%)]" />
            <div className="relative">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center shadow-lg shadow-cyan-500/25 mb-4">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-white">Set up two-factor authentication</h1>
              <p className="mt-1 text-sm text-slate-400">
                Add this account to an authenticator app
              </p>
            </div>
          </div>

          <div className="px-8 py-8">
            <div className="space-y-5">
              {/* Secret key */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Secret key
                </label>
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 font-mono text-sm text-slate-700 break-all">
                  {step.setup.secret}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Enter this key manually in your authenticator app (Google Authenticator, Authy, 1Password, etc.).
                </p>
              </div>

              {/* Setup URI */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Setup URI
                </label>
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 font-mono text-xs text-slate-600 break-all">
                  {step.setup.otpauthUri}
                </div>
              </div>

              {/* Code form */}
              <form onSubmit={handleEnrol} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="code" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Authentication code
                  </label>
                  <input
                    id="code"
                    name="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    placeholder="000000"
                    className={`w-full px-4 py-3 rounded-lg border transition-all text-center font-mono text-lg tracking-widest ${
                      fieldError['code']
                        ? 'border-red-300 bg-red-50 focus:ring-2 focus:ring-red-100'
                        : 'border-slate-200 bg-slate-50 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'
                    } focus:outline-none`}
                    aria-describedby={fieldError['code'] === undefined ? undefined : 'code-error'}
                  />
                  <FieldMessage id="code-error" message={fieldError['code']} />
                </div>

                {formError !== null && (
                  <div className="flex items-start gap-3 p-4 rounded-lg bg-red-50 border border-red-200">
                    <svg className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p role="alert" className="text-sm text-red-700">{formError}</p>
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={restart}
                    className="flex-1 px-4 py-3 rounded-lg bg-slate-100 text-slate-700 font-medium hover:bg-slate-200 transition-all"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-gradient-to-r from-cyan-500 to-teal-600 text-white font-semibold shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    ) : (
                      'Confirm'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // MFA code screen
  if (step.name === 'code') {
    return (
      <div className="w-full max-w-md mx-auto">
        <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-8 py-8 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(8,145,178,0.2),_transparent_50%)]" />
            <div className="relative">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center shadow-lg shadow-cyan-500/25 mb-4">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-white">Two-factor authentication</h1>
              <p className="mt-1 text-sm text-slate-400">
                Enter the six-digit code from your authenticator app
              </p>
            </div>
          </div>

          <div className="px-8 py-8">
            <form onSubmit={handleCode} className="space-y-5" noValidate>
              <div>
                <label htmlFor="code" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Authentication code
                </label>
                <input
                  id="code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  placeholder="000000"
                  className={`w-full px-4 py-3 rounded-lg border transition-all text-center font-mono text-lg tracking-widest ${
                    fieldError['code']
                      ? 'border-red-300 bg-red-50 focus:ring-2 focus:ring-red-100'
                      : 'border-slate-200 bg-slate-50 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'
                  } focus:outline-none`}
                  aria-describedby={fieldError['code'] === undefined ? undefined : 'code-error'}
                />
                <FieldMessage id="code-error" message={fieldError['code']} />
              </div>

              {formError !== null && (
                <div className="flex items-start gap-3 p-4 rounded-lg bg-red-50 border border-red-200">
                  <svg className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p role="alert" className="text-sm text-red-700">{formError}</p>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={restart}
                  className="flex-1 px-4 py-3 rounded-lg bg-slate-100 text-slate-700 font-medium hover:bg-slate-200 transition-all"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-gradient-to-r from-cyan-500 to-teal-600 text-white font-semibold shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  ) : (
                    'Verify'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Password login screen
  return (
    <div className="w-full max-w-md mx-auto">
      <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-8 py-8 relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(8,145,178,0.2),_transparent_50%)]" />
          <div className="relative">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center shadow-lg shadow-cyan-500/25">
                <span className="text-white font-bold">M</span>
              </div>
              <div>
                <div className="text-white font-bold">MediChain</div>
                <div className="text-slate-400 text-xs">Admin Portal</div>
              </div>
            </div>
            <h1 className="text-2xl font-bold text-white">Welcome back</h1>
            <p className="mt-1 text-sm text-slate-400">
              Staff sign-in. This portal is not for buyer accounts.
            </p>
          </div>
        </div>

        {/* Form */}
        <div className="px-8 py-8">
          <form onSubmit={handlePassword} className="space-y-5" noValidate>
            {/* Email/phone */}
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
                placeholder="you@company.com"
                className={`w-full px-4 py-3 rounded-lg border transition-all ${
                  fieldError['identifier']
                    ? 'border-red-300 bg-red-50 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 bg-slate-50 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'
                } focus:outline-none`}
                aria-describedby={fieldError['identifier'] === undefined ? undefined : 'identifier-error'}
              />
              <FieldMessage id="identifier-error" message={fieldError['identifier']} />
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

            {/* Error */}
            {formError !== null && (
              <div className="flex items-start gap-3 p-4 rounded-lg bg-red-50 border border-red-200">
                <svg className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p role="alert" className="text-sm text-red-700">{formError}</p>
              </div>
            )}

            {/* Submit */}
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

          {/* Security notice */}
          <div className="mt-6 p-4 rounded-lg bg-slate-50 border border-slate-200">
            <div className="flex items-start gap-3">
              <svg className="w-5 h-5 text-slate-400 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-xs text-slate-500">
                Staff accounts are provisioned by your administrator. Contact support if you need access.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}