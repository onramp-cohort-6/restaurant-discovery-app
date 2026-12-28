'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

// An admin list's heading, with its search box and filter on the right
export function AdminListHeader({
  eyebrow,
  title,
  titleId,
  children,
}: {
  eyebrow: string;
  title: string;
  titleId: string;
  children: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-2">
        <span
          aria-live="polite"
          className="text-[13px] font-semibold tracking-[0.06em] text-ink-muted uppercase"
        >
          {eyebrow}
        </span>
        <h1
          id={titleId}
          tabIndex={-1}
          className="font-display text-[40px] leading-none font-bold tracking-[-0.02em] outline-none"
        >
          {title}
        </h1>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </header>
  );
}

const SEARCH_DELAY_MS = 300;

// Searches once the admin stops typing
export function SearchBox({
  label,
  placeholder,
  onSearch,
}: {
  label: string;
  placeholder: string;
  onSearch: (q: string) => void;
}) {
  const [text, setText] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => onSearch(text.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, onSearch]);

  return (
    <input
      type="search"
      aria-label={label}
      placeholder={placeholder}
      maxLength={100}
      value={text}
      onChange={(event) => setText(event.target.value)}
      className="min-h-11 w-60 rounded-xl border border-line-strong bg-white px-3.5 text-[15px] outline-none focus-visible:border-ink"
    />
  );
}

export function Pager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
}) {
  if (pages <= 1) return null;
  const button =
    'inline-flex min-h-10 items-center rounded-full border border-line-strong bg-white px-4 font-semibold hover:bg-sand disabled:opacity-50';
  return (
    <nav
      aria-label="Pages"
      className="flex items-center justify-between gap-3 text-sm"
    >
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className={button}
      >
        Previous
      </button>
      <span className="text-ink-muted">
        Page {page} of {pages}
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        className={button}
      >
        Next
      </button>
    </nav>
  );
}

// The white table card of an admin list. A column without a visible title
// passes srOnly.
export function AdminTable({
  labelledBy,
  columns,
  children,
}: {
  labelledBy: string;
  columns: { title: string; srOnly?: boolean }[];
  children: React.ReactNode;
}) {
  return (
    // relative: keeps the headers' sr-only labels inside the scroll area
    <div className="relative overflow-x-auto rounded-[20px] border border-line bg-white">
      <table
        aria-labelledby={labelledBy}
        className="w-full min-w-[720px] text-left text-sm"
      >
        <thead>
          <tr className="border-b border-line text-xs font-semibold tracking-[0.06em] text-ink-muted uppercase">
            {columns.map(({ title, srOnly }) => (
              <th key={title} scope="col" className={CELL}>
                <span className={cn(srOnly && 'sr-only')}>{title}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const CELL = 'py-3 pr-4 first:pl-5 last:pr-5';

const TONES = {
  neutral: 'bg-sand text-ink-muted',
  good: 'bg-[#E6EEDD] text-olive',
  waiting: 'bg-[#FBEBD3] text-[#8A5A00]',
  bad: 'bg-terracotta-soft text-terracotta-dark',
};

export function Badge({
  tone,
  children,
}: {
  tone: keyof typeof TONES;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

// The number of pages. Goes back to the last one when the list gets shorter
// than the page shown. While another page loads, `data` is the previous one:
// its count keeps the pager, and the keyboard focus on it, in place, but it
// can't tell whether the new page exists.
export function useLastPage(
  data: { total: number; pageSize: number } | undefined,
  isLoading: boolean,
  page: number,
  setPage: (page: number) => void,
): number {
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  useEffect(() => {
    if (data && !isLoading && page > pages) setPage(pages);
  }, [data, isLoading, page, pages, setPage]);
  return pages;
}
