"use client";

import { useState } from "react";
import { minutesText, type FocusDay } from "@/lib/pomodoro/summary";
import { cn, formatDate } from "@/lib/utils";

const DAY_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const DAY_LONG = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
/** The scale never goes below one default Pomodoro, so a short day reads short. */
const SCALE_FLOOR = 25;

/**
 * Focus minutes per day of the current Week (Monday–Sunday): one red column
 * per day. Hover or focus a day for its minutes and finished sessions; the
 * same numbers are in a table for screen readers. Today's and the busiest
 * day's minutes sit on their columns.
 */
export function FocusWeek({ days, today }: { days: FocusDay[]; today: string }) {
  const [active, setActive] = useState<number | null>(null);
  const total = days.reduce((sum, d) => sum + d.minutes, 0);
  const sessions = days.reduce((sum, d) => sum + d.sessions, 0);
  const top = Math.max(SCALE_FLOOR, ...days.map((d) => d.minutes));
  const peak = total > 0 ? days.findIndex((d) => d.minutes === top) : -1;
  const shown = active === null ? null : days[active];

  return (
    <div className="card p-[1.125rem]">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[0.8125rem] text-muted">Menit fokus per hari</p>
        <p className="font-display text-sm font-semibold tabular-nums">{minutesText(total)}</p>
      </div>

      <div className="relative mt-3">
        <div className="flex h-32 items-stretch border-b border-border-strong pt-5" onPointerLeave={() => setActive(null)}>
          {days.map((day, i) => {
            const future = day.date > today;
            const pct = (day.minutes / top) * 100;
            const label = future
              ? `${DAY_LONG[i]}, ${formatDate(day.date, { withYear: false })}: belum dijalani`
              : `${DAY_LONG[i]}, ${formatDate(day.date, { withYear: false })}: ${day.minutes} menit fokus, ${day.sessions} sesi selesai`;
            return (
              <div
                key={day.date}
                role="img"
                aria-label={label}
                tabIndex={future ? -1 : 0}
                onPointerEnter={() => setActive(future ? null : i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className={cn(
                  "flex flex-1 items-end justify-center rounded-t-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--focus)",
                  active === i && "bg-surface-2/70",
                )}
              >
                {day.minutes > 0 && (
                  <span
                    className="relative w-[min(1.5rem,60%)] rounded-t-[4px] bg-mark-red"
                    style={{ height: `${pct}%`, minHeight: 3 }}
                  >
                    {(i === peak || day.date === today) && (
                      <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-[0.6875rem] leading-none text-text-2 tabular-nums">
                        {day.minutes}
                      </span>
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div aria-hidden="true" className="mt-1.5 flex">
          {days.map((day, i) => (
            <span
              key={day.date}
              className={cn(
                "flex-1 text-center text-[0.6875rem]",
                day.date === today ? "font-semibold text-text" : "text-muted",
                day.date > today && "opacity-60",
              )}
            >
              {DAY_SHORT[i]}
            </span>
          ))}
        </div>

        {total === 0 && (
          <p className="pointer-events-none absolute inset-x-2 top-6 text-center text-[0.8125rem] text-muted">
            Belum ada sesi fokus minggu ini. Mulai dari tombol timer di pojok layar.
          </p>
        )}

        {shown && active !== null && (
          <div
            role="tooltip"
            className={cn(
              "pointer-events-none absolute bottom-full z-10 mb-1 w-max max-w-48 rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs shadow-lg",
              active === 0 ? "left-0" : active === 6 ? "right-0" : "-translate-x-1/2",
            )}
            style={active > 0 && active < 6 ? { left: `${((active + 0.5) / 7) * 100}%` } : undefined}
          >
            <p className="font-display text-sm font-semibold tabular-nums">{shown.minutes} menit</p>
            <p className="text-muted">
              {DAY_LONG[active]}, {formatDate(shown.date, { withYear: false })} · {shown.sessions} sesi selesai
            </p>
          </div>
        )}
      </div>

      <p className="mt-3 text-[0.8125rem] text-muted">
        {sessions} sesi selesai minggu ini
      </p>

      <table className="sr-only">
        <caption>Menit fokus per hari, minggu ini</caption>
        <thead>
          <tr>
            <th scope="col">Hari</th>
            <th scope="col">Menit fokus</th>
            <th scope="col">Sesi selesai</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day, i) => (
            <tr key={day.date}>
              <th scope="row">
                {DAY_LONG[i]}, {formatDate(day.date, { withYear: false })}
              </th>
              <td>{day.minutes}</td>
              <td>{day.sessions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
