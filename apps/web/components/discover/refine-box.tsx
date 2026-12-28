import { useState, type FormEvent } from 'react';
import {
  AI_SEARCH_QUERY_MAX,
  aiSearchSentenceSchema,
  type AiSearchFilters,
} from '@repo/contracts';
import { ArrowUpIcon } from './icons';

interface RefineBoxProps {
  filters: AiSearchFilters;
  disabled: boolean; // No searches left today
  onRefine: (text: string) => void;
}

// Follow-ups the filters can answer, minus the ones already on
function suggestions({ tag, openNow }: AiSearchFilters): string[] {
  return [
    'Make it cheaper',
    !tag.includes('quiet') && 'Somewhere quieter',
    !tag.includes('outdoor-seating') && 'Somewhere with outdoor seating',
    !openNow && 'Open now',
  ].filter((text) => text !== false);
}

export function RefineBox({ filters, disabled, onRefine }: RefineBoxProps) {
  const [text, setText] = useState('');
  const sentence = aiSearchSentenceSchema.safeParse(text);
  const canSend = sentence.success && !disabled;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (canSend) onRefine(sentence.data);
  };

  return (
    <div className="sticky bottom-5 mt-3 flex flex-col gap-2.5 rounded-3xl border border-line bg-[rgba(250,247,242,.94)] p-4">
      <label htmlFor="refine" className="text-[15px] font-semibold">
        Not quite it? Keep talking — I’ll adjust these results.
      </label>
      <form
        onSubmit={submit}
        className="flex items-center gap-2.5 rounded-full border-[1.5px] border-ink bg-white py-1.5 pr-1.5 pl-5 shadow-[0_12px_36px_rgba(80,40,15,.14)] focus-within:ring-4 focus-within:ring-terracotta/20"
      >
        <input
          id="refine"
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={AI_SEARCH_QUERY_MAX}
          autoComplete="off"
          placeholder="e.g. make it cheaper, or somewhere with outdoor seating"
          className="min-h-11 w-full min-w-0 bg-transparent text-base font-medium outline-none placeholder:text-[#7a6a5e]"
        />
        <button
          type="submit"
          aria-label="Refine results"
          disabled={!canSend}
          className="inline-flex size-12 flex-none items-center justify-center rounded-full bg-terracotta text-white hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ArrowUpIcon size={20} />
        </button>
      </form>
      {/* One scrolling row on a phone, where the box covers the results */}
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] min-[721px]:flex-wrap">
        {suggestions(filters).map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            disabled={disabled}
            onClick={() => onRefine(suggestion)}
            className="inline-flex min-h-9 flex-none items-center rounded-full border border-line-strong bg-white px-4 text-sm font-medium hover:border-ink disabled:opacity-60"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}
