import { describe, expect, it } from "vitest";
import {
  advance,
  choose,
  cleanRun,
  cleanSettings,
  clock,
  DEFAULT_SETTINGS,
  following,
  initialRun,
  pause,
  progress,
  remaining,
  reset,
  skip,
  start,
  withSettings,
  type Settings,
} from "./model";

const MIN = 60_000;
const T0 = Date.parse("2026-12-08T00:00:00Z");
const ids = () => {
  let n = 0;
  return () => `run-${++n}`;
};
const settings: Settings = { ...DEFAULT_SETTINGS };

describe("pomodoro model", () => {
  it("starts with a waiting 25-minute focus", () => {
    const run = initialRun(settings);
    expect(run).toMatchObject({ phase: "fokus", round: 0, status: "idle", left: 25 * MIN });
    expect(clock(remaining(run, T0))).toBe("25:00");
  });

  it("counts down from an end time, so a reload or a sleeping tab keeps it right", () => {
    const run = start(initialRun(settings), T0, "a");
    expect(remaining(run, T0 + 10 * MIN)).toBe(15 * MIN);
    expect(progress(run, settings, T0 + 5 * MIN)).toBeCloseTo(0.2);
    expect(clock(remaining(run, T0 + 25 * MIN - 400))).toBe("00:01");
  });

  it("pauses and resumes without counting the pause", () => {
    let run = start(initialRun(settings), T0, "a");
    run = pause(run, T0 + 10 * MIN);
    expect(run).toMatchObject({ status: "paused", left: 15 * MIN, ranMs: 10 * MIN });
    run = start(run, T0 + 40 * MIN, "ignored");
    expect(run.runId).toBe("a");
    expect(run.endsAt).toBe(T0 + 55 * MIN);

    const { run: next, transitions } = advance(run, settings, T0 + 56 * MIN, ids());
    expect(transitions).toHaveLength(1);
    expect(transitions[0].log).toEqual({
      id: "a",
      started_at: new Date(T0).toISOString(),
      ended_at: new Date(T0 + 55 * MIN).toISOString(),
      planned_minutes: 25,
      focus_seconds: 25 * 60,
      completed: true,
    });
    expect(next).toMatchObject({ phase: "istirahat", round: 1, status: "idle", left: 5 * MIN });
  });

  it("goes focus → break → focus …, with a long break after every fourth focus", () => {
    expect(following("fokus", 0, settings)).toEqual({ phase: "istirahat", round: 1 });
    expect(following("istirahat", 1, settings)).toEqual({ phase: "fokus", round: 1 });
    expect(following("fokus", 3, settings)).toEqual({ phase: "panjang", round: 4 });
    expect(following("panjang", 4, settings)).toEqual({ phase: "fokus", round: 0 });
  });

  it("logs breaks never, and only focus", () => {
    let run = start(initialRun(settings), T0, "a");
    run = advance(run, settings, T0 + 25 * MIN, ids()).run;
    run = start(run, T0 + 26 * MIN, "b");
    const { transitions } = advance(run, settings, T0 + 31 * MIN, ids());
    expect(transitions).toEqual([{ ended: "istirahat", next: "fokus", log: null, completed: true }]);
  });

  it("with Mulai otomatis, catches up on phases that ended while the tab slept", () => {
    const auto = { ...settings, autoStart: true };
    const run = start(initialRun(auto), T0, "a");
    // 25 focus + 5 break + 25 focus ended; the second break is running.
    const { run: next, transitions } = advance(run, auto, T0 + 57 * MIN, ids());
    expect(transitions.map((t) => t.ended)).toEqual(["fokus", "istirahat", "fokus"]);
    expect(transitions.filter((t) => t.log).map((t) => t.log?.id)).toEqual(["a", "run-2"]);
    expect(next).toMatchObject({ phase: "istirahat", round: 2, status: "running", endsAt: T0 + 60 * MIN });
  });

  it("logs a focus skipped or reset after a minute as cut short, and drops shorter ones", () => {
    const run = start(initialRun(settings), T0, "a");
    const skipped = skip(run, settings, T0 + 12 * MIN);
    expect(skipped.transition.log).toMatchObject({ id: "a", focus_seconds: 12 * 60, completed: false });
    expect(skipped.run).toMatchObject({ phase: "istirahat", status: "idle", round: 1 });

    expect(skip(run, settings, T0 + 30_000).transition.log).toBeNull();
    expect(reset(run, settings, T0 + 2 * MIN)).toMatchObject({ log: { completed: false, focus_seconds: 120 }, run: { phase: "fokus", status: "idle" } });
    expect(reset(initialRun(settings), settings, T0).log).toBeNull();
    expect(choose(run, settings, "istirahat", T0 + 3 * MIN)).toMatchObject({ log: { focus_seconds: 180 }, run: { phase: "istirahat", status: "idle" } });
  });

  it("applies new lengths to a waiting phase at once, never to a running one", () => {
    const longer = { ...settings, fokus: 50 };
    expect(withSettings(initialRun(settings), longer).left).toBe(50 * MIN);
    const running = start(initialRun(settings), T0, "a");
    expect(withSettings(running, longer).endsAt).toBe(T0 + 25 * MIN);
  });

  it("reads stored settings and runs defensively", () => {
    expect(cleanSettings({ fokus: 999, istirahat: "x", every: 1, sound: false, corner: "atas" })).toEqual({
      ...DEFAULT_SETTINGS,
      fokus: 180,
      every: 2,
      sound: false,
    });
    expect(cleanRun(null, settings)).toEqual(initialRun(settings));
    expect(cleanRun({ phase: "tidur", status: "idle" }, settings)).toEqual(initialRun(settings));
    expect(cleanRun({ phase: "fokus", status: "running", endsAt: null }, settings)).toEqual(initialRun(settings));
    const stored = start(initialRun(settings), T0, "a");
    expect(cleanRun(JSON.parse(JSON.stringify(stored)), settings)).toEqual(stored);
  });
});
