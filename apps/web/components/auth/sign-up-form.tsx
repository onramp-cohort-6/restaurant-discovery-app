'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { signUpRequestSchema, type SignUpRequest } from '@repo/contracts';
import { describedBy, FieldRow } from '@/components/claims/claim-ui';
import { PRIMARY_BUTTON } from '@/components/reviews/styles';
import { useAuth } from '@/hooks/use-auth';
import { errorMessage } from '@/lib/api';
import { CheckEmail } from './check-email';

export function SignUpForm() {
  const { signUp } = useAuth();
  const [sent, setSent] = useState<SignUpRequest | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpRequest>({ resolver: zodResolver(signUpRequestSchema) });

  const submit = async (values: SignUpRequest) => {
    try {
      await signUp(values);
      setSent(values);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (sent) {
    return (
      <CheckEmail
        onResend={() => signUp(sent)}
        onChangeEmail={() => setSent(null)}
      >
        We sent a link to{' '}
        <strong className="break-words text-ink">{sent.email}</strong>. Open it
        to finish.
      </CheckEmail>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(submit)}
      noValidate
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FieldRow
          id="firstName"
          label="First name"
          error={errors.firstName?.message}
        >
          <input
            id="firstName"
            autoComplete="given-name"
            aria-invalid={!!errors.firstName}
            aria-describedby={describedBy('firstName', errors.firstName)}
            {...register('firstName')}
          />
        </FieldRow>
        <FieldRow
          id="lastName"
          label="Last name"
          error={errors.lastName?.message}
        >
          <input
            id="lastName"
            autoComplete="family-name"
            aria-invalid={!!errors.lastName}
            aria-describedby={describedBy('lastName', errors.lastName)}
            {...register('lastName')}
          />
        </FieldRow>
      </div>
      <FieldRow id="email" label="Email" error={errors.email?.message}>
        <input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={!!errors.email}
          aria-describedby={describedBy('email', errors.email)}
          {...register('email')}
        />
      </FieldRow>
      <button type="submit" disabled={isSubmitting} className={PRIMARY_BUTTON}>
        {isSubmitting && (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        )}
        Create account
      </button>
      <p className="text-center text-[13px] text-ink-muted">
        Next: open the link we email you, then pick your top 3 cuisines. No
        password needed.
      </p>
    </form>
  );
}
