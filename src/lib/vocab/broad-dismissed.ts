"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Terms you said stay terms ("Tetap istilah" on a "Jadikan domain"
 * suggestion), so the suggestion does not come back. Kept in this browser
 * only: it is a preference about a hint, not data.
 */
const KEY = "istilah-teknis:tetap-istilah";
const EMPTY: ReadonlySet<string> = new Set();

let cache: { raw: string | null; set: ReadonlySet<string> } = { raw: null, set: EMPTY };
const listeners = new Set<() => void>();

function read(): ReadonlySet<string> {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // no storage: nothing dismissed
  }
  if (raw === cache.raw) return cache.set;
  let ids: unknown = [];
  try {
    ids = raw ? JSON.parse(raw) : [];
  } catch {
    ids = [];
  }
  cache = { raw, set: new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []) };
  return cache.set;
}

function write(ids: ReadonlySet<string>) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...ids]));
  } catch {
    // remembering is a convenience only
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => event.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The dismissed term ids, and a way to dismiss one more. */
export function useDismissedBroad(): [ReadonlySet<string>, (id: string) => void] {
  const dismissed = useSyncExternalStore(subscribe, read, () => EMPTY);
  const dismiss = useCallback((id: string) => write(new Set([...read(), id])), []);
  return [dismissed, dismiss];
}
