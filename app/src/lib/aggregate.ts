import { addDays, daysBetween, daysInMonth, monthKey, shortMonth } from "./format";
import { HABITS_CORE, HABITS_EXTRA, PILLARS, PRAYERS, type Entity } from "./schema";

export interface Period {
  from: string; // inclusive ISO date
  to: string; // inclusive ISO date
  label: string;
  isAll?: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function monthPeriod(key: string): Period {
  return { from: `${key}-01`, to: `${key}-${pad(daysInMonth(key))}`, label: key };
}
export function yearPeriod(year: number): Period {
  return { from: `${year}-01-01`, to: `${year}-12-31`, label: String(year) };
}
export const ALL_TIME: Period = { from: "0000-01-01", to: "9999-12-31", label: "All time", isAll: true };

export const inPeriod = (date: string, p: Period): boolean => date !== "" && date >= p.from && date <= p.to;

type Named = { name: string; value: number };
const sortDesc = (m: Map<string, number>): Named[] =>
  [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

// ---------------- finance ----------------
export function financeSummary(items: Entity<"finance">[], p: Period) {
  let income = 0;
  let outcome = 0;
  let saving = 0;
  const byCategory = new Map<string, number>();
  const byPlatform = new Map<string, number>();
  for (const f of items) {
    if (!inPeriod(f.date, p)) continue;
    if (f.type === "income") income += f.amount;
    else if (f.type === "saving") saving += f.amount;
    else {
      outcome += f.amount;
      const cat = f.category || "Uncategorised";
      byCategory.set(cat, (byCategory.get(cat) ?? 0) + f.amount);
      const plat = f.platform || "Unknown";
      byPlatform.set(plat, (byPlatform.get(plat) ?? 0) + f.amount);
    }
  }
  return {
    income,
    outcome,
    saving,
    net: income - outcome,
    byCategory: sortDesc(byCategory),
    byPlatform: sortDesc(byPlatform),
  };
}

export function financeByMonth(items: Entity<"finance">[], year: number) {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    key: `${year}-${pad(i + 1)}`,
    month: shortMonth(`${year}-${pad(i + 1)}`),
    income: 0,
    outcome: 0,
    saving: 0,
  }));
  for (const f of items) {
    if (!f.date.startsWith(`${year}-`)) continue;
    const row = rows[Number(f.date.slice(5, 7)) - 1];
    row[f.type] += f.amount;
  }
  return rows;
}

// ---------------- ibadah / habits ----------------
export function ibadahSummary(items: Entity<"ibadah">[], p: Period, todayIso: string) {
  const done = items.filter((i) => i.done);
  // "All time" starts at the first record of any kind; with no records at all, no days have elapsed.
  let start = p.from;
  if (p.isAll) start = items.reduce((min, i) => (i.date < min ? i.date : min), todayIso);
  const end = p.to < todayIso ? p.to : todayIso;
  const days = end >= start && !(p.isAll && items.length === 0) ? daysBetween(start, end) + 1 : 0;

  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const i of items) {
    if (i.date < start || i.date > end) continue;
    seen.add(i.habit);
    if (i.done) counts.set(i.habit, (counts.get(i.habit) ?? 0) + 1);
  }
  const habits = [...HABITS_CORE, ...HABITS_EXTRA.filter((h) => seen.has(h))];
  const perHabit = habits.map((habit) => {
    const n = counts.get(habit) ?? 0;
    return { habit, done: n, days, pct: days ? n / days : 0 };
  });
  const prayerDone = PRAYERS.reduce((s, h) => s + (counts.get(h) ?? 0), 0);
  const prayerPct = days ? prayerDone / (days * PRAYERS.length) : 0;

  // Streak of "perfect" days (all five prayers done), counted back from today.
  const perDay = new Map<string, number>();
  for (const i of done) {
    if ((PRAYERS as readonly string[]).includes(i.habit)) perDay.set(i.date, (perDay.get(i.date) ?? 0) + 1);
  }
  const perfect = (d: string) => (perDay.get(d) ?? 0) >= PRAYERS.length;
  let cursor = perfect(todayIso) ? todayIso : addDays(todayIso, -1);
  let streak = 0;
  while (perfect(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return { days, perHabit, prayerPct, streak };
}

// ---------------- daily ----------------
export function dailySummary(items: Entity<"daily">[], p: Period) {
  const counts = new Map<string, number>(PILLARS.map((x) => [x, 0]));
  let logged = 0;
  let slots = 0;
  for (const d of items) {
    if (!inPeriod(d.date, p)) continue;
    const filled = d.real.filter((s) => s.pillar || s.activity.trim());
    if (filled.length) logged++;
    for (const s of d.real) {
      if (!s.pillar) continue;
      slots++;
      counts.set(s.pillar, (counts.get(s.pillar) ?? 0) + 1);
    }
  }
  const byPillar = PILLARS.map((name) => ({ name: name as string, value: counts.get(name) ?? 0 }));
  const productive = counts.get("Productive") ?? 0;
  return { logged, slots, byPillar, productiveShare: slots ? productive / slots : 0 };
}

// ---------------- books ----------------
export function bookSummary(items: Entity<"book">[], p: Period) {
  const finished = items.filter(
    (b) => b.status === "Finished" && (b.endDate ? inPeriod(b.endDate, p) : p.isAll === true),
  );
  const rated = finished.filter((b) => b.rating > 0);
  return {
    finished: finished.length,
    pages: finished.reduce((s, b) => s + (b.pages ?? 0), 0),
    avgRating: rated.length ? rated.reduce((s, b) => s + b.rating, 0) / rated.length : 0,
    reading: items.filter((b) => b.status === "Reading"),
  };
}

// ---------------- wishlist ----------------
export function wishlistSummary(items: Entity<"wishlist">[], p: Period) {
  const pending = items.filter((w) => !w.bought);
  const bought = items.filter((w) => w.bought && inPeriod(w.realDate || w.date, p));
  return {
    pendingCount: pending.length,
    pendingTotal: pending.reduce((s, w) => s + (w.price ?? 0), 0),
    unpriced: pending.filter((w) => w.price === null).length,
    boughtCount: bought.length,
    boughtSpent: bought.reduce((s, w) => s + (w.realPrice ?? w.price ?? 0), 0),
  };
}

// ---------------- tasks ----------------
export function taskSummary(items: Entity<"task">[], todayIso: string) {
  const open = items.filter((t) => t.status !== "done");
  const overdue = open.filter((t) => t.due !== "" && t.due < todayIso);
  const weekEnd = addDays(todayIso, 7);
  const upcoming = open
    .filter((t) => t.due !== "" && t.due >= todayIso && t.due <= weekEnd)
    .sort((a, b) => a.due.localeCompare(b.due));
  return { open: open.length, overdue, upcoming, done: items.length - open.length };
}

// ---------------- monthly targets ----------------
export function monthlyTargets(items: Entity<"monthly">[], month: string) {
  const m = items.find((x) => x.month === month);
  const targets = (m?.targets ?? []).filter((t) => t.text.trim());
  return { total: targets.length, done: targets.filter((t) => t.done).length, targets };
}

export { monthKey };
