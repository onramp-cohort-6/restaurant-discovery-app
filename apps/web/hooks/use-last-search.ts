'use client';

import { useSyncExternalStore } from 'react';

// The browse and AI search pages remember their URL, search included, so "Back to results"
// on a branch page returns to the same search. Kept per tab, for the visit.
const KEY = 'tawla:last-search';
const FALLBACK = '/search';

export function rememberSearch(url: string) {
  try {
    sessionStorage.setItem(KEY, url);
  } catch {
    // Storage blocked: "Back to results" falls back to /search
  }
}

function read(): string {
  try {
    const url = sessionStorage.getItem(KEY);
    // Only ever a path on this site
    return url && /^\/(ai-)?search(\?|$)/.test(url) ? url : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

// Session storage doesn't change while a branch page is open
const subscribe = () => () => {};

export function useLastSearchUrl(): string {
  return useSyncExternalStore(subscribe, read, () => FALLBACK);
}
