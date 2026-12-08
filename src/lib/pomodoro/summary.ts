import { addDays } from "../report-template";
import { TIMEZONE } from "../utils";

/** A logged focus session as the Dashboard reads it (pomodoro_sessions). */
export type FocusRow = { started_at: string; focus_seconds: number; completed: boolean };

export type FocusDay = {
  /** YYYY-MM-DD in the app's timezone. */
  date: string;
  minutes: number;
  /** Sessions that ran to the end. */
  sessions: number;
};

/** A moment's calendar date in a timezone (YYYY-MM-DD). */
export function dateIn(iso: string, timeZone: string = TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/**
 * Focus per day of one Week (Monday–Sunday, the app's Week convention), from
 * the sessions' start times in the app's timezone. Minutes count every
 * session, cut short or not; `sessions` only the ones that ran to the end.
 */
export function focusWeek(rows: readonly FocusRow[], period: { start: string; end: string }, timeZone: string = TIMEZONE): FocusDay[] {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: addDays(period.start, i), seconds: 0, sessions: 0 }));
  const byDate = new Map(days.map((d) => [d.date, d]));
  for (const row of rows) {
    const day = byDate.get(dateIn(row.started_at, timeZone));
    if (!day) continue;
    day.seconds += row.focus_seconds;
    if (row.completed) day.sessions += 1;
  }
  return days.map(({ date, seconds, sessions }) => ({ date, minutes: Math.round(seconds / 60), sessions }));
}

/** The query window around a Week: a day either side, so every timezone's dates are in it. */
export function weekWindow(period: { start: string; end: string }) {
  return { from: `${addDays(period.start, -1)}T00:00:00Z`, to: `${addDays(period.end, 2)}T00:00:00Z` };
}

/** "3 j 20 m", "45 m". */
export function minutesText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} j${m > 0 ? ` ${m} m` : ""}` : `${m} m`;
}
