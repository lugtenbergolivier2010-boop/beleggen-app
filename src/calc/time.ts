export const isoDay = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const utc = (day: string) => new Date(`${day.slice(0, 10)}T00:00:00Z`);

export const addDays = (day: string, n: number): string => {
  const d = utc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const isWeekday = (day: string): boolean => {
  const w = utc(day).getUTCDay();
  return w !== 0 && w !== 6;
};

/** Weekdays after `from` up to and including `to`. Market holidays count as weekdays. */
export function weekdaysBetween(from: string, to: string): number {
  let n = 0;
  for (let d = addDays(from, 1); d <= to; d = addDays(d, 1)) if (isWeekday(d)) n++;
  return n;
}

export const STALE_AFTER_WEEKDAYS = 5;
export const isStale = (asOf: string, today: string): boolean =>
  weekdaysBetween(asOf.slice(0, 10), today) > STALE_AFTER_WEEKDAYS;

/** Regular New York session, 9:30 to 16:00. Holidays are not known here. */
export function usMarketOpen(now: Date): boolean {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  if (get("weekday") === "Sat" || get("weekday") === "Sun") return false;
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return minutes >= 570 && minutes < 960;
}

/** Most recent value on or before `day`, at most `maxAge` days old. */
export function valueOn(daily: Record<string, number> | undefined, day: string, maxAge = 7): number | null {
  if (!daily) return null;
  for (let i = 0; i <= maxAge; i++) {
    const v = daily[addDays(day, -i)];
    if (v !== undefined) return v;
  }
  return null;
}

export function latest(daily: Record<string, number> | undefined): { day: string; value: number } | null {
  if (!daily) return null;
  const day = Object.keys(daily).sort().at(-1);
  return day ? { day, value: daily[day]! } : null;
}
