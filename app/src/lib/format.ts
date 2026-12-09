const pad = (n: number) => String(n).padStart(2, "0");

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const today = (): string => toISO(new Date());

export function parseISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86_400_000);
}
export const monthKey = (iso: string): string => iso.slice(0, 7);
export function daysInMonth(key: string): number {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}
export function addMonths(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Formats an ISO date as "05 Mar 2026". Anything that is not a real ISO date is shown as-is. */
export function fmtDate(iso: string): string {
  if (!iso) return "–";
  if (!ISO_DATE.test(iso)) return iso;
  const d = parseISO(iso);
  if (toISO(d) !== iso) return iso; // e.g. 2026-02-30 would silently roll over to 2 Mar
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
export function fmtWeekday(iso: string): string {
  return parseISO(iso).toLocaleDateString("en-US", { weekday: "long" });
}
export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}
export function shortMonth(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short" });
}

const idr = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
export const fmtMoney = (n: number): string => idr.format(n);
export const fmtCompact = (n: number): string =>
  new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
export const fmtPct = (n: number): string => `${Math.round(n * 100)}%`;
export const fmtNum = (n: number): string => new Intl.NumberFormat("id-ID").format(n);
