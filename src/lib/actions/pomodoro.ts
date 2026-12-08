"use server";

import { requireUser } from "../auth";
import type { SessionLog } from "../pomodoro/model";
import type { ActionResult } from "../types";
import { dbError } from "./form";

/** At most this many sessions per call (a long offline stretch is sent in parts). */
const MAX_PER_CALL = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function valid(log: SessionLog): boolean {
  const started = Date.parse(log?.started_at);
  const ended = Date.parse(log?.ended_at);
  return (
    UUID.test(String(log?.id)) &&
    Number.isFinite(started) &&
    Number.isFinite(ended) &&
    Number.isInteger(log.planned_minutes) &&
    Number.isInteger(log.focus_seconds) &&
    typeof log.completed === "boolean"
  );
}

/**
 * Saves focus sessions the floating timer finished (spec: docs/SPEC_POMODORO.md).
 * Each carries the id the browser gave it when it started, so sending one
 * again (another tab, a retry after being offline) does nothing. The
 * database checks the rest (lengths, order, owner).
 *
 * No revalidatePath: a session ends while you are on any page, and
 * refreshing a page with a 3D world under you would rebuild it. The timer
 * refreshes the Dashboard itself when it is the page you are on.
 */
export async function logPomodoroSessions(logs: SessionLog[]): Promise<ActionResult | { error: string; rejected: true }> {
  const { supabase } = await requireUser();
  const rows = (Array.isArray(logs) ? logs : [])
    .slice(0, MAX_PER_CALL)
    .filter(valid)
    .map(({ id, started_at, ended_at, planned_minutes, focus_seconds, completed }) => ({
      id,
      started_at,
      ended_at,
      planned_minutes,
      focus_seconds,
      completed,
    }));
  if (rows.length === 0) return;

  const { error } = await supabase.from("pomodoro_sessions").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  // A check the database will never accept (class 23: a session paused for days, say) is told
  // apart from a passing failure, so the timer drops the first and retries the second.
  if (error?.code?.startsWith("23")) return { ...dbError(error), rejected: true };
  if (error) return dbError(error);
}
