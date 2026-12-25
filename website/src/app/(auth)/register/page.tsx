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
    <div className="w-full">
      <Card variant="elevated" size="lg" className="w-full">
        <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-brand-50 text-brand-700">
          <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
            />
          </svg>
        </span>

        <PageHeader
          title="Create your account"
          description="Join MediChain — it's free to get started"
          className="mb-6"
        />

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Full name */}
          <div className="space-y-1.5">
            <Label htmlFor="fullName">Full name</Label>
            <Input
              id="fullName"
              name="fullName"
              type="text"
              autoComplete="name"
              autoFocus
              placeholder="John Doe"
              invalid={fieldError['fullName'] !== undefined}
              aria-describedby={
                fieldError['fullName'] === undefined ? undefined : 'fullName-error'
              }
            />
            <FieldMessage id="fullName-error" message={fieldError['fullName']} />
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email address</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              invalid={fieldError['email'] !== undefined}
              aria-describedby={fieldError['email'] === undefined ? undefined : 'email-error'}
            />
            <FieldMessage id="email-error" message={fieldError['email']} />
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              invalid={fieldError['password'] !== undefined}
              aria-describedby={
                fieldError['password'] === undefined ? undefined : 'password-error'
              }
            />
            <p className="text-xs text-slate-500">
              At least 12 characters. A short phrase of a few words is stronger and easier to
              remember.
            </p>
            <FieldMessage id="password-error" message={fieldError['password']} />
          </div>

          {/* Tenant code (optional) */}
          <div className="space-y-1.5">
            <Label htmlFor="tenantCode">
              Pharma company code <span className="font-normal text-slate-400">(optional)</span>
            </Label>
            <Input
              id="tenantCode"
              name="tenantCode"
              type="text"
              placeholder="SUNRISE"
              invalid={fieldError['tenantCode'] !== undefined}
              aria-describedby={
                fieldError['tenantCode'] === undefined ? undefined : 'tenantCode-error'
              }
            />
            <FieldMessage id="tenantCode-error" message={fieldError['tenantCode']} />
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
              <AlertTitle>We could not create your account</AlertTitle>
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          {/* Submit button */}
          <Button type="submit" loading={submitting} className="w-full">
            {submitting ? 'Creating account…' : 'Create account'}
          </Button>
        </form>

        {/* Login link */}
        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-brand-700 hover:underline">
            Sign in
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
