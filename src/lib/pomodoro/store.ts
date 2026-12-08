"use client";

import { useSyncExternalStore } from "react";
import { todayISO } from "../utils";
import { cleanRun, cleanSettings, DEFAULT_SETTINGS, initialRun, type Run, type SessionLog, type Settings } from "./model";

/**
 * The timer's state in localStorage: the settings, the current run, the
 * focus sessions still to be sent to the database, and today's tally for
 * the panel. One key, shared by every tab (the `storage` event keeps them
 * in step), so the timer carries on across pages, reloads and tabs.
 */
const KEY = "pomodoro:v1";

export type Today = { date: string; sessions: number; seconds: number };
export type PomodoroState = {
  settings: Settings;
  run: Run;
  pending: SessionLog[];
  today: Today;
  /** Ids of the last sessions logged here or in another tab, so none is counted twice. */
  seen: string[];
};

const FALLBACK: PomodoroState = {
  settings: DEFAULT_SETTINGS,
  run: initialRun(DEFAULT_SETTINGS),
  pending: [],
  today: { date: "", sessions: 0, seconds: 0 },
  seen: [],
};

let cache: { raw: string | null | undefined; state: PomodoroState } = { raw: undefined, state: FALLBACK };
const listeners = new Set<() => void>();

function parse(raw: string | null): PomodoroState {
  let value: Partial<PomodoroState> = {};
  try {
    value = raw ? (JSON.parse(raw) as Partial<PomodoroState>) : {};
  } catch {
    value = {};
  }
  const settings = cleanSettings(value.settings);
  const pending = Array.isArray(value.pending) ? value.pending.filter((p) => p && typeof p.id === "string").slice(-200) : [];
  const today = value.today && typeof value.today.date === "string" ? value.today : FALLBACK.today;
  const seen = Array.isArray(value.seen) ? value.seen.filter((id): id is string => typeof id === "string").slice(-100) : [];
  return { settings, run: cleanRun(value.run, settings), pending, today, seen };
}

export function readState(): PomodoroState {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // no storage: the timer still runs, for this page only
    return cache.state;
  }
  if (raw === cache.raw) return cache.state;
  cache = { raw, state: parse(raw) };
  return cache.state;
}

export function writeState(next: PomodoroState) {
  const raw = JSON.stringify(next);
  cache = { raw, state: next };
  try {
    window.localStorage.setItem(KEY, raw);
  } catch {
    // kept in memory only
  }
  for (const listener of listeners) listener();
}

export function updateState(change: (state: PomodoroState) => PomodoroState) {
  writeState(change(readState()));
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

export function usePomodoro(): PomodoroState {
  return useSyncExternalStore(subscribe, readState, () => FALLBACK);
}

/** Adds sessions to the queue for the database (once each) and to today's tally. */
export function withLogs(state: PomodoroState, logs: readonly SessionLog[]): PomodoroState {
  if (logs.length === 0) return state;
  const known = new Set([...state.seen, ...state.pending.map((p) => p.id)]);
  const fresh = logs.filter((l) => !known.has(l.id));
  if (fresh.length === 0) return state;
  const date = todayISO();
  const base = state.today.date === date ? state.today : { date, sessions: 0, seconds: 0 };
  return {
    ...state,
    pending: [...state.pending, ...fresh],
    seen: [...state.seen, ...fresh.map((l) => l.id)].slice(-100),
    today: {
      date,
      sessions: base.sessions + fresh.filter((l) => l.completed).length,
      seconds: base.seconds + fresh.reduce((sum, l) => sum + l.focus_seconds, 0),
    },
  };
}

/** Today's tally as of now (yesterday's does not count). */
export function todayOf(state: PomodoroState): Today {
  const date = todayISO();
  return state.today.date === date ? state.today : { date, sessions: 0, seconds: 0 };
}
