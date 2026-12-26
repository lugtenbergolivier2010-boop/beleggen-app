/** Reads "1.234,56", "1,234.56", "12,5" and "12.5". A single separator is always the decimal one. */
export function parseNumber(text: string): number | null {
  const s = text.replace(/[\s€$]/g, "");
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return null;
  const at = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  const n = at < 0 ? Number(s) : Number(`${s.slice(0, at).replace(/[.,]/g, "")}.${s.slice(at + 1)}`);
  return Number.isFinite(n) ? n : null;
}
