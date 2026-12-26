import type { Currency } from "../types";

const LOCALE = "en-IE"; // English text with euros
const money = (currency: Currency) => new Intl.NumberFormat(LOCALE, { style: "currency", currency, currencyDisplay: "narrowSymbol" });
const formats = { EUR: money("EUR"), USD: money("USD") };
const percent = new Intl.NumberFormat(LOCALE, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const shares = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 6 });
const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const NONE = "—";
export const cash = (n: number | null, c: Currency = "EUR") => (n === null ? NONE : formats[c].format(n));
export const pct = (n: number | null) => (n === null ? NONE : percent.format(n));
export const count = (n: number) => shares.format(n);
export const rate = (n: number) => n.toFixed(4);

/** What a rounded number says: a gain of €0.001 shows as €0.00 and is neither up nor down. */
export const direction = (n: number | null, step = 0.005): "up" | "down" | "flat" =>
  n === null || Math.abs(n) < step ? "flat" : n > 0 ? "up" : "down";
const signed = (n: number, step: number, f: (n: number) => string) => {
  const d = direction(n, step);
  return `${d === "up" ? "+" : d === "down" ? "−" : ""}${f(Math.abs(n))}`;
};
export const signedCash = (n: number | null, c: Currency = "EUR") => (n === null ? NONE : signed(n, 0.005, (x) => cash(x, c)));
export const signedPct = (n: number | null) => (n === null ? NONE : signed(n, 0.0005, pct));

export const day = (iso: string) => dayFormat.format(new Date(`${iso.slice(0, 10)}T12:00:00`));
/** A close has only a date, a live quote also has a time. */
export const moment = (iso: string) => (iso.length > 10 ? timeFormat.format(new Date(iso)) : day(iso));

const formatOf = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", options);
const clock = formatOf({ hour: "2-digit", minute: "2-digit" }), named = formatOf({ weekday: "short", day: "numeric", month: "short" });
const namedTime = formatOf({ weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** A moment in as few words as will do: a time today, a weekday this year, a full date before that. */
export function when(at: string, now = new Date()): string {
  const d = new Date(at.length > 10 ? at : `${at}T12:00:00`);
  if (at.length > 10) return (d.toDateString() === now.toDateString() ? clock : namedTime).format(d);
  return d.getFullYear() === now.getFullYear() ? named.format(d) : day(at);
}

export const sentence = (parts: string[]) => { const s = parts.join(", "); return s.charAt(0).toUpperCase() + s.slice(1); };
