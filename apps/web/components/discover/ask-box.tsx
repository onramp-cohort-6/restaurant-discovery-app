'use client';

import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AI_SEARCH_QUERY_MAX, aiSearchSentenceSchema } from '@repo/contracts';
import { useAiSearchQuota } from '@/hooks/use-ai-search';
import { aiSearchUrl } from '@/lib/ai-search-url';
import { cn } from '@/lib/utils';
import { ArrowRightIcon, ClockIcon } from './icons';

// "12 of 30 AI searches left today". Nothing for admins, who have no limit.
export function SearchesLeft({ className }: { className?: string }) {
  const { data: quota } = useAiSearchQuota(true);
  if (!quota || quota.dailyLimit === null) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[13px] text-ink-muted',
        className,
      )}
    >
      <ClockIcon size={15} />
      {quota.remainingToday} of {quota.dailyLimit} AI searches left today
    </span>
  );
}

// The search box of design Option A's signed-in Home (screen 1)
export function AskBox({ draft = '' }: { draft?: string }) {
  const router = useRouter();
  const { data: quota } = useAiSearchQuota(true);
  const [text, setText] = useState(draft);
  const sentence = aiSearchSentenceSchema.safeParse(text);
  const canSearch = sentence.success && quota?.remainingToday !== 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (canSearch) router.push(aiSearchUrl({ query: sentence.data }));
  };
  // Enter searches, Shift+Enter starts a new line
  const submitOnEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    submit(event);
  };

  return (
    <form
      onSubmit={submit}
      className="flex w-full flex-col gap-3 rounded-[28px] border-[1.5px] border-ink bg-white pt-5 pr-4 pb-3.5 pl-6 text-left shadow-[0_18px_50px_rgba(80,40,15,.12)] focus-within:shadow-[0_0_0_4px_rgba(178,60,28,.18),0_18px_50px_rgba(80,40,15,.12)]"
    >
      <label htmlFor="ask" className="sr-only">
        Describe the place you want
      </label>
      <textarea
        id="ask"
        rows={2}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={submitOnEnter}
        maxLength={AI_SEARCH_QUERY_MAX}
        placeholder="e.g. a quiet Italian spot under $30 in Hamra, open now"
        className="min-h-16 w-full resize-none bg-transparent text-[22px] leading-[1.4] font-medium outline-none placeholder:text-[#7a6a5e]"
      />
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchesLeft />
        <span className="hidden flex-1 text-right text-[13px] text-ink-muted min-[721px]:inline">
          Price per person, vibe, area, open now — just say it.
        </span>
        <button
          type="submit"
          disabled={!canSearch}
          className="ml-auto inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-terracotta px-6 text-base font-semibold whitespace-nowrap text-white hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          Find places
          <ArrowRightIcon size={18} strokeWidth={2.2} />
        </button>
      </div>
    </form>
  );
}
