'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { magicLinkRequestSchema, type MagicLinkRequest } from '@repo/contracts';
import { describedBy, FieldRow } from '@/components/claims/claim-ui';
import { PRIMARY_BUTTON } from '@/components/reviews/styles';
import { useAuth } from '@/hooks/use-auth';
import { errorMessage } from '@/lib/api';
import { CheckEmail } from './check-email';

export function SignInForm() {
  const { requestMagicLink } = useAuth();
  const [sent, setSent] = useState<MagicLinkRequest | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MagicLinkRequest>({
    resolver: zodResolver(magicLinkRequestSchema),
  });

  const submit = async (values: MagicLinkRequest) => {
    try {
      await requestMagicLink(values);
      setSent(values);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (sent) {
    return (
      <CheckEmail
        onResend={() => requestMagicLink(sent)}
        onChangeEmail={() => setSent(null)}
      >
        If <strong className="break-words text-ink">{sent.email}</strong> has an
        account, we emailed it a sign-in link.
      </CheckEmail>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(submit)}
      noValidate
      className="flex flex-col gap-4"
    >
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
        Email me a sign-in link
      </button>
      <p className="text-center text-[13px] text-ink-muted">
        No password needed.
      </p>
    </form>
  );
}
