'use client';

import { useSyncExternalStore } from 'react';
import { useUser } from './use-auth';

// The browse and AI search pages remember their URL, search included, so "Back to results"
// on a branch page returns to the same search. Kept per tab, for the visit.
const KEY = 'tawla:last-search';
const FALLBACK = '/search';

// An AI search is private: pass its owner, so nobody else is sent back to it
export function rememberSearch(url: string, ownerId = '') {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ url, ownerId }));
  } catch {
    // Storage blocked: "Back to results" falls back to /search
  }
}

function read(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function urlFor(stored: string | null, userId: string | undefined): string {
  try {
    const { url, ownerId } = JSON.parse(stored ?? '{}');
    if (ownerId && ownerId !== userId) return FALLBACK;
    // Only ever a path on this site
    return /^\/(ai-)?search(\?|$)/.test(url) ? url : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

// Session storage doesn't change while a branch page is open
const subscribe = () => () => {};

export function useLastSearchUrl(): string {
  const { user } = useUser({ redirectOnUnauthenticated: false });
  const stored = useSyncExternalStore(subscribe, read, () => null);
  return urlFor(stored, user?.id);
}
