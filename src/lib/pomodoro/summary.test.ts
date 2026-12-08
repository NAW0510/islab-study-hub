import { describe, expect, it } from "vitest";
import { dateIn, focusWeek, minutesText, weekWindow } from "./summary";

const period = { start: "2026-12-07", end: "2026-12-13" };

describe("focus summary", () => {
  it("reads dates in the app's timezone, not UTC", () => {
    // 23:30 UTC on Sunday is already Monday in Jakarta (UTC+7).
    expect(dateIn("2026-12-06T23:30:00Z", "Asia/Jakarta")).toBe("2026-12-07");
    expect(dateIn("2026-12-06T23:30:00Z", "UTC")).toBe("2026-12-06");
  });

  it("adds up a Week, Monday to Sunday, counting only finished sessions as sessions", () => {
    const days = focusWeek(
      [
        { started_at: "2026-12-06T23:30:00Z", focus_seconds: 1500, completed: true }, // Monday in Jakarta
        { started_at: "2026-12-08T02:00:00Z", focus_seconds: 1500, completed: true },
        { started_at: "2026-12-08T03:00:00Z", focus_seconds: 600, completed: false },
        { started_at: "2026-12-14T02:00:00Z", focus_seconds: 1500, completed: true }, // next Week
      ],
      period,
      "Asia/Jakarta",
    );
    expect(days.map((d) => d.date)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(days[0]).toEqual({ date: "2026-12-07", minutes: 25, sessions: 1 });
    expect(days[1]).toEqual({ date: "2026-12-08", minutes: 35, sessions: 1 });
    expect(days.slice(2).every((d) => d.minutes === 0 && d.sessions === 0)).toBe(true);
  });

  it("queries a day either side of the Week", () => {
    expect(weekWindow(period)).toEqual({ from: "2026-12-06T00:00:00Z", to: "2026-12-15T00:00:00Z" });
  });

  it("writes minutes as hours and minutes", () => {
    expect(minutesText(0)).toBe("0 m");
    expect(minutesText(45)).toBe("45 m");
    expect(minutesText(120)).toBe("2 j");
    expect(minutesText(200)).toBe("3 j 20 m");
  });
});
