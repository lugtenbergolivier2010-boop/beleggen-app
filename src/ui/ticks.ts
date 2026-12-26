import type { View } from "../calc/view";
import { addDays, addMonths, isOpen, isWeekday, minuteOf, openTime, tradingTime } from "../calc/time";

export interface Tick { x: number; label: string }

const local = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", options);
const clock = local({ hour: "2-digit", minute: "2-digit" }), weekday = local({ weekday: "short" });
const date = local({ day: "numeric", month: "short" }), month = local({ month: "short" });
const noon = (day: string) => new Date(`${day}T12:00:00`);

/** At most `most` of them, counted back from the last. */
const some = <T>(all: T[], most: number): T[] => { const k = Math.ceil(all.length / most); return all.filter((_, i) => (all.length - 1 - i) % k === 0); };

/** Moments worth naming under a chart: clock times, days, weeks, months or years, whatever suits its length. */
export function ticks({ moments, fine }: View, most = 5): Tick[] {
  const first = moments[0]!, last = moments.at(-1)!, span = last.x - first.x;
  const from = first.at.slice(0, 10), to = last.at.slice(0, 10);
  if (fine) {
    if (span <= 1.2) {
      const out: Tick[] = [], long = span > 0.3;
      for (let t = Math.ceil(minuteOf(first.at) / 15) * 15; t <= minuteOf(last.at); t += 15) {
        const d = new Date(t * 60_000);
        if (isOpen(t) && (!long || (d.getMinutes() === 0 && d.getHours() % 2 === 0))) out.push({ x: tradingTime(t), label: clock.format(d) });
      }
      return some(out, most);
    }
    const out: Tick[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) if (isWeekday(d)) out.push({ x: openTime(d), label: weekday.format(noon(d)) });
    return some(out.filter((t) => t.x >= first.x), most + 1);
  }
  const out: Tick[] = [];
  if (span <= 90) {
    const daily = span <= 8;
    for (let d = from; d <= to; d = addDays(d, 1))
      if (daily ? isWeekday(d) : noon(d).getDay() === 1) out.push({ x: openTime(d), label: date.format(noon(d)) });
    return some(out.filter((t) => t.x >= first.x), most);
  }
  const months = span / 21.7, every = months <= 5 ? 1 : months <= 10 ? 2 : months <= 15 ? 3 : months <= 30 ? 6 : 12 * Math.ceil(months / 60);
  for (let d = addMonths(`${from.slice(0, 7)}-01`, 1); d <= to; d = addMonths(d, 1)) {
    const n = Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
    if (n % every === 0) out.push({ x: openTime(d), label: n % 12 === 0 ? d.slice(0, 4) : month.format(noon(d)) });
  }
  return out;
}
