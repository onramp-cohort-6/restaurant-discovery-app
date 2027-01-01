'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { GHOST_BUTTON } from '@/components/reviews/styles';
import { errorMessage } from '@/lib/api';

// Shown once the form is sent. `children` says what to expect, and must not
// promise an account exists: the API doesn't say.
export function CheckEmail({
  children,
  onResend,
  onChangeEmail,
}: {
  children: React.ReactNode;
  onResend: () => Promise<unknown>;
  onChangeEmail: () => void;
}) {
  const [isSending, setIsSending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // The form this replaces had the focus
  useEffect(() => heading.current?.focus(), []);

  const resend = async () => {
    setIsSending(true);
    try {
      await onResend();
      toast.success('We sent a new link. Only the newest one works.');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-[20px] border border-line bg-white p-6">
      <MailCheck className="size-8 text-terracotta" aria-hidden />
      <h2
        ref={heading}
        tabIndex={-1}
        className="font-display text-2xl font-bold tracking-[-0.01em] outline-none"
      >
        Check your email
      </h2>
      <p className="text-[15px] leading-normal text-ink-muted">
        {children} The link works once, for 15 minutes.
      </p>
      <p className="text-sm text-ink-muted">
        Nothing there? Look in your spam folder first.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={resend}
          disabled={isSending}
          className={GHOST_BUTTON}
        >
          {isSending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Send it again
        </button>
        <button
          type="button"
          onClick={onChangeEmail}
          disabled={isSending}
          className="min-h-11 px-3 text-[15px] font-semibold hover:text-terracotta"
        >
          Change email
        </button>
      </div>
    </div>
  );
}
