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

const OLD_AFTER_WEEKDAYS = 5;
/** Days a price entered by hand stays in use. */
export const TYPED_DAYS = 31;
export const isOld = (asOf: string, typed: boolean, today: string): boolean =>
  typed ? asOf < addDays(today, -TYPED_DAYS) : weekdaysBetween(asOf.slice(0, 10), today) > OLD_AFTER_WEEKDAYS;

/** The same day of the month `n` months away, or the last day of a shorter month. */
export function addMonths(day: string, n: number): string {
  const d = utc(day), date = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(date, last));
  return d.toISOString().slice(0, 10);
}

// Below, a minute is a whole number of minutes since 1970 and a day number a whole number of days since 1970.
const DAY = 1440;
/** Regular New York session, 9:30 to 16:00. Holidays are not known here. */
const OPENS = 570;
export const SESSION = 390;

export const minuteOf = (iso: string): number => Math.floor(Date.parse(iso) / 60_000);
export const isoMinute = (minute: number): string => new Date(minute * 60_000).toISOString();

const works = (n: number) => (n + 3) % 7 < 5; // day 0 was a Thursday
/** Weekdays since Monday 5 January 1970. A weekend day counts as the Monday after it. */
const weekdayOf = (n: number) => { const d = n - 4, week = Math.floor(d / 7); return week * 5 + Math.min(d - week * 7, 5); };

const NEW_YORK = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23" });
const offsets = new Map<number, number>();
/** Minutes to add to UTC for New York. Read at noon there: the clock only changes on Sunday nights. */
function offset(n: number): number {
  let o = offsets.get(n);
  if (o === undefined) offsets.set(n, o = Number(NEW_YORK.format(new Date((n * DAY + 17 * 60) * 60_000))) * 60 - 17 * 60);
  return o;
}
function newYork(minute: number): { n: number; clock: number } {
  const there = minute + offset(Math.floor(minute / DAY)), n = Math.floor(there / DAY);
  return { n, clock: there - n * DAY };
}

export function isOpen(minute: number): boolean {
  const { n, clock } = newYork(minute);
  return works(n) && clock >= OPENS && clock < OPENS + SESSION;
}
export const usMarketOpen = (now: Date): boolean => isOpen(Math.floor(now.getTime() / 60_000));

/** The latest minute in which New York can have traded. */
export function lastTraded(minute: number): number {
  let { n, clock } = newYork(minute);
  if (works(n) && clock >= OPENS) return Math.min(minute, minute - clock + OPENS + SESSION);
  do n--; while (!works(n));
  return n * DAY + OPENS + SESSION - offset(n);
}

/**
 * Trading time: one unit is one weekday session in New York, so nights and weekends take no room in a chart.
 * 100.5 is halfway through session 100, 101 is the end of it and also the start of the next one.
 */
export function tradingTime(minute: number): number {
  const { n, clock } = newYork(minute);
  return weekdayOf(n) + (works(n) ? Math.min(1, Math.max(0, (clock - OPENS) / SESSION)) : 0);
}
/** Trading time at which a day opens. For a weekend day that is Monday. */
export const openTime = (day: string): number => weekdayOf(utc(day).getTime() / 86_400_000);
/** Trading time at which a day has closed. */
export const closeTime = (day: string): number => {
  const n = utc(day).getTime() / 86_400_000;
  return weekdayOf(n) + (works(n) ? 1 : 0);
};
/** Date in New York. */
export const tradingDay = (minute: number): string => new Date(newYork(minute).n * 86_400_000).toISOString().slice(0, 10);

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
