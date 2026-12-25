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
  Skeleton,
} from '@medichain/ui';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';

import { resetPassword } from '@/features/auth/api';
import { FieldMessage } from '@/features/auth/components/field-message';
import { fieldErrorsFromApi } from '@/features/auth/form-helpers';
import { fieldErrors, resetPasswordSchema } from '@/features/auth/schemas';

/**
 * Consume a reset code and set a new password.
 *
 * The API has already revoked every existing session — on every device — by the time
 * this succeeds, so the user is sent to sign in rather than being logged in here.
 * Silently establishing a session would hide the fact that other devices were signed
 * out, which is exactly the thing the user needs to know.
 *
 * The identifier comes from the query string as an input default rather than being
 * mirrored into state, so there is no effect and no cascading render.
 */

/**
 * Placeholder for the card the form renders into, so the Suspense boundary reserves
 * the same space the finished screen occupies.
 */
function AuthCardSkeleton() {
  return (
    <Card variant="elevated" size="lg" className="w-full" aria-hidden="true">
      <Skeleton className="h-11 w-11" />
      <Skeleton className="mt-5 h-7 w-56" />
      <Skeleton className="mt-2 h-4 w-full max-w-xs" />
      <div className="mt-6 space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </Card>
  );
}

function ResetPasswordForm() {
  const router = useRouter();
  const identifierFromUrl = useSearchParams().get('identifier') ?? '';
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const data = new FormData(event.currentTarget);
    const parsed = resetPasswordSchema.safeParse({
      identifier: String(data.get('identifier') ?? ''),
      code: String(data.get('code') ?? ''),
      newPassword: String(data.get('newPassword') ?? ''),
    });

    if (!parsed.success) {
      setFieldError(fieldErrors(parsed.error));
      return;
    }

    setFieldError({});
    setSubmitting(true);

    try {
      await resetPassword(parsed.data);
      router.replace('/login?reset=1');
    } catch (error) {
      if (error instanceof ApiError) {
        const mapped = fieldErrorsFromApi(error);
        setFieldError(mapped);
        if (Object.keys(mapped).length === 0) setFormError(error.message);
      } else {
        setFormError('Something went wrong. Try again.');
      }
      setSubmitting(false);
    }
  }

  return (
    <Card variant="elevated" size="lg" className="w-full">
      <PageHeader
        title="Choose a new password"
        description="Enter the code we sent you and your new password. Every device will be signed out."
        className="mb-6"
      />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="identifier">Email or phone</Label>
          <Input
            id="identifier"
            name="identifier"
            defaultValue={identifierFromUrl}
            autoComplete="username"
            invalid={fieldError['identifier'] !== undefined}
            aria-describedby={
              fieldError['identifier'] === undefined ? undefined : 'identifier-error'
            }
          />
          <FieldMessage id="identifier-error" message={fieldError['identifier']} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="code">Six-digit code</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            invalid={fieldError['code'] !== undefined}
            aria-describedby={fieldError['code'] === undefined ? undefined : 'code-error'}
          />
          <FieldMessage id="code-error" message={fieldError['code']} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="newPassword">New password</Label>
          <Input
            id="newPassword"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            invalid={fieldError['newPassword'] !== undefined}
            aria-describedby={
              fieldError['newPassword'] === undefined ? undefined : 'newPassword-error'
            }
          />
          <p className="text-xs text-slate-500">At least 12 characters.</p>
          <FieldMessage id="newPassword-error" message={fieldError['newPassword']} />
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
            <AlertTitle>We could not set your new password</AlertTitle>
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}

        <Button type="submit" loading={submitting} className="w-full">
          Set new password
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

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthCardSkeleton />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
