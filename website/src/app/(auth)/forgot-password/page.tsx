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
import { useState, type FormEvent } from 'react';

import { forgotPassword } from '@/features/auth/api';
import { FieldMessage } from '@/features/auth/components/field-message';
import { fieldErrors, forgotPasswordSchema } from '@/features/auth/schemas';

/**
 * Request a password-reset code.
 *
 * The API answers identically whether or not the account exists, so this screen
 * must not pretend to know better: it always says a code has been sent. That is not
 * a UX compromise, it is the point — a screen that said "no such account" would
 * turn this endpoint into a way to test which email addresses are registered.
 */

/** A navigation link styled as the primary action. */
const PRIMARY_LINK =
  'inline-flex h-10 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand-700 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const data = new FormData(event.currentTarget);
    const parsed = forgotPasswordSchema.safeParse({
      identifier: String(data.get('identifier') ?? ''),
    });

    if (!parsed.success) {
      setFieldError(fieldErrors(parsed.error));
      return;
    }

    setFieldError({});
    setSubmitting(true);

    try {
      const result = await forgotPassword(parsed.data);
      setDevCode(result.devCode ?? null);
      setSentTo(parsed.data.identifier);
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (sentTo !== null) {
    return (
      <Card variant="elevated" size="lg" className="w-full">
        <PageHeader
          title="Check your inbox"
          description="If an account exists for this address, a reset code is on its way."
          className="mb-5"
        />

        <Alert
          variant="success"
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          }
        >
          <AlertTitle>Reset code sent to {sentTo}</AlertTitle>
          <AlertDescription>
            It expires shortly and can only be used once.
          </AlertDescription>
        </Alert>

        {devCode !== null && (
          <Alert
            variant="warning"
            className="mt-4"
            icon={
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                />
              </svg>
            }
          >
            <AlertTitle>Development only</AlertTitle>
            <AlertDescription>
              The API returned the code directly: <span className="font-mono">{devCode}</span>
            </AlertDescription>
          </Alert>
        )}

        <div className="mt-6 flex flex-col gap-3">
          <Link
            href={`/reset-password?identifier=${encodeURIComponent(sentTo)}`}
            className={PRIMARY_LINK}
          >
            Enter the code
          </Link>
          <Link
            href="/login"
            className="text-center text-sm font-medium text-brand-700 hover:underline"
          >
            Back to sign in
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card variant="elevated" size="lg" className="w-full">
      <PageHeader
        title="Reset your password"
        description="We will send a one-time code to your email or phone."
        className="mb-6"
      />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="identifier">Email or phone</Label>
          <Input
            id="identifier"
            name="identifier"
            autoComplete="username"
            autoFocus
            invalid={fieldError['identifier'] !== undefined}
            aria-describedby={
              fieldError['identifier'] === undefined ? undefined : 'identifier-error'
            }
          />
          <FieldMessage id="identifier-error" message={fieldError['identifier']} />
        </div>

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
            <AlertTitle>We could not send the code</AlertTitle>
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}

        <Button type="submit" loading={submitting} className="w-full">
          Send reset code
        </Button>
      </form>

      <p className="mt-6 text-sm text-slate-600">
        <Link href="/login" className="font-medium text-brand-700 hover:underline">
          Back to sign in
        </Link>
      </p>
    </Card>
  );
}
