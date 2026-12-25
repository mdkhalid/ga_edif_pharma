'use client';

import { ApiError } from '@medichain/api-client';
import type { MfaSetupResult } from '@medichain/shared-types';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  Input,
  Label,
  PageHeader,
} from '@medichain/ui';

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

const LOCK_ICON = (
  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
    />
  </svg>
);

const SHIELD_ICON = (
  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
    />
  </svg>
);

const WARNING_ICON = (
  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
    />
  </svg>
);

/** The product shell every sign-in step sits in: wordmark, heading, content. */
function AuthCard({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card variant="elevated" className="w-full">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand-700 text-base font-bold text-white">
          M
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900">MediChain</p>
          <p className="text-xs text-slate-500">Admin Portal</p>
        </div>
      </div>

      {icon !== undefined && (
        <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          {icon}
        </span>
      )}

      <PageHeader title={title} description={description} />

      <div className="mt-6">{children}</div>
    </Card>
  );
}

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
      <AuthCard
        icon={SHIELD_ICON}
        title="Save your recovery codes"
        description="Each code can be used once in place of your authenticator app"
      >
        <div className="space-y-6">
          <Alert variant="warning" icon={WARNING_ICON}>
            <AlertDescription>
              They are shown only this once — store them somewhere safe before continuing.
            </AlertDescription>
          </Alert>

          <div className="grid grid-cols-2 gap-2">
            {recoveryCodes.map((code) => (
              <div
                key={code}
                className="rounded-[var(--radius-control)] bg-slate-50 px-3 py-2.5 text-center font-mono text-sm text-slate-700 ring-1 ring-inset ring-slate-200"
              >
                {code}
              </div>
            ))}
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={() => router.replace('/dashboard')}
          >
            Continue to dashboard
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </Button>
        </div>
      </AuthCard>
    );
  }

  // MFA enrollment screen
  if (step.name === 'enrol') {
    return (
      <AuthCard
        icon={LOCK_ICON}
        title="Set up two-factor authentication"
        description="Add this account to an authenticator app"
      >
        <div className="space-y-5">
          {/* Secret key */}
          <div>
            <p className="mb-1.5 block text-sm font-medium text-slate-700">Secret key</p>
            <div className="break-all rounded-[var(--radius-control)] bg-slate-50 px-4 py-3 font-mono text-sm text-slate-700 ring-1 ring-inset ring-slate-200">
              {step.setup.secret}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Enter this key manually in your authenticator app (Google Authenticator, Authy,
              1Password, etc.).
            </p>
          </div>

          {/* Setup URI */}
          <div>
            <p className="mb-1.5 block text-sm font-medium text-slate-700">Setup URI</p>
            <div className="break-all rounded-[var(--radius-control)] bg-slate-50 px-4 py-3 font-mono text-xs text-slate-600 ring-1 ring-inset ring-slate-200">
              {step.setup.otpauthUri}
            </div>
          </div>

          {/* Code form */}
          <form onSubmit={handleEnrol} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="code">Authentication code</Label>
              <Input
                id="code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                placeholder="000000"
                className="text-center font-mono text-lg tracking-widest"
                invalid={fieldError['code'] !== undefined}
                aria-describedby={fieldError['code'] === undefined ? undefined : 'code-error'}
              />
              <FieldMessage id="code-error" message={fieldError['code']} />
            </div>

            {formError !== null && (
              <Alert variant="danger">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <div className="flex gap-3">
              <Button type="button" variant="secondary" className="flex-1" onClick={restart}>
                Back
              </Button>
              <Button type="submit" className="flex-1" loading={submitting}>
                Confirm
              </Button>
            </div>
          </form>
        </div>
      </AuthCard>
    );
  }

  // MFA code screen
  if (step.name === 'code') {
    return (
      <AuthCard
        icon={LOCK_ICON}
        title="Two-factor authentication"
        description="Enter the six-digit code from your authenticator app"
      >
        <form onSubmit={handleCode} className="space-y-5" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="code">Authentication code</Label>
            <Input
              id="code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              placeholder="000000"
              className="text-center font-mono text-lg tracking-widest"
              invalid={fieldError['code'] !== undefined}
              aria-describedby={fieldError['code'] === undefined ? undefined : 'code-error'}
            />
            <FieldMessage id="code-error" message={fieldError['code']} />
          </div>

          {formError !== null && (
            <Alert variant="danger">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          <div className="flex gap-3">
            <Button type="button" variant="secondary" className="flex-1" onClick={restart}>
              Back
            </Button>
            <Button type="submit" className="flex-1" loading={submitting}>
              Verify
            </Button>
          </div>
        </form>
      </AuthCard>
    );
  }

  // Password login screen
  return (
    <AuthCard
      title="Welcome back"
      description="Staff sign-in. This portal is not for buyer accounts."
    >
      <form onSubmit={handlePassword} className="space-y-5" noValidate>
        {/* Email/phone */}
        <div className="space-y-1.5">
          <Label htmlFor="identifier">Email or phone</Label>
          <Input
            id="identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            autoFocus
            placeholder="you@company.com"
            invalid={fieldError['identifier'] !== undefined}
            aria-describedby={
              fieldError['identifier'] === undefined ? undefined : 'identifier-error'
            }
          />
          <FieldMessage id="identifier-error" message={fieldError['identifier']} />
        </div>

        {/* Password */}
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            invalid={fieldError['password'] !== undefined}
            aria-describedby={fieldError['password'] === undefined ? undefined : 'password-error'}
          />
          <FieldMessage id="password-error" message={fieldError['password']} />
        </div>

        {/* Error */}
        {formError !== null && (
          <Alert variant="danger">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}

        {/* Submit */}
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
          {submitting ? null : (
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          )}
        </Button>
      </form>

      {/* Security notice */}
      <Alert variant="info" className="mt-6">
        <AlertDescription>
          Staff accounts are provisioned by your administrator. Contact support if you need access.
        </AlertDescription>
      </Alert>
    </AuthCard>
  );
}
