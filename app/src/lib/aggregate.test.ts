import { describe, expect, it } from "vitest";
import {
  ALL_TIME,
  bookSummary,
  dailySummary,
  financeByMonth,
  financeSummary,
  ibadahSummary,
  monthPeriod,
  monthlyTargets,
  taskSummary,
  wishlistSummary,
  yearPeriod,
} from "./aggregate";
import { emptySlots, PRAYERS, type Entity } from "./schema";

const meta = { id: "x", createdAt: 0, updatedAt: 0 };
const fin = (date: string, type: Entity<"finance">["type"], amount: number, category = "Kebutuhan", platform = "Cash"): Entity<"finance"> => ({
  ...meta, id: `${date}${type}${amount}${category}`, date, type, amount, category, platform, note: "",
});
const hab = (date: string, habit: string, done = true): Entity<"ibadah"> => ({ ...meta, id: `${date}_${habit}`, date, habit, done });

describe("financeSummary", () => {
  const rows = [
    fin("2026-03-01", "income", 1_000_000, "Pemasukan"),
    fin("2026-03-05", "outcome", 20_000, "Transportasi", "Gopay"),
    fin("2026-03-06", "outcome", 30_000, "Kebutuhan", "Cash"),
    fin("2026-03-07", "saving", 100_000, "Tabungan"),
    fin("2026-04-01", "outcome", 999, "Kebutuhan"),
  ];
  it("totals only the selected month", () => {
    const s = financeSummary(rows, monthPeriod("2026-03"));
    expect(s).toMatchObject({ income: 1_000_000, outcome: 50_000, saving: 100_000, net: 950_000 });
  });
  it("groups outcome by category and platform, largest first", () => {
    const s = financeSummary(rows, monthPeriod("2026-03"));
    expect(s.byCategory).toEqual([{ name: "Kebutuhan", value: 30_000 }, { name: "Transportasi", value: 20_000 }]);
    expect(s.byPlatform[0]).toEqual({ name: "Cash", value: 30_000 });
  });
  it("includes everything for all time, and is inclusive of period edges", () => {
    expect(financeSummary(rows, ALL_TIME).outcome).toBe(50_999);
    expect(financeSummary([fin("2026-03-31", "outcome", 5)], monthPeriod("2026-03")).outcome).toBe(5);
    expect(financeSummary([fin("2026-03-01", "outcome", 5)], monthPeriod("2026-03")).outcome).toBe(5);
  });
  it("returns zeros for no data", () => {
    expect(financeSummary([], ALL_TIME)).toMatchObject({ income: 0, outcome: 0, saving: 0, net: 0, byCategory: [] });
  });
  it("buckets a year into 12 months", () => {
    const m = financeByMonth(rows, 2026);
    expect(m).toHaveLength(12);
    expect(m[2]).toMatchObject({ month: "Mar", income: 1_000_000, outcome: 50_000, saving: 100_000 });
    expect(m[3].outcome).toBe(999);
    expect(financeByMonth(rows, 2025).every((r) => r.income + r.outcome + r.saving === 0)).toBe(true);
  });
});

describe("ibadahSummary", () => {
  it("computes per-habit percentage over elapsed days only", () => {
    // Period is March; "today" is March 10 so only 10 days count.
    const items = [hab("2026-03-01", "Dzuhur"), hab("2026-03-02", "Dzuhur"), hab("2026-03-03", "Dzuhur", false), hab("2026-03-20", "Dzuhur")];
    const s = ibadahSummary(items, monthPeriod("2026-03"), "2026-03-10");
    expect(s.days).toBe(10);
    const dz = s.perHabit.find((h) => h.habit === "Dzuhur")!;
    expect(dz).toMatchObject({ done: 2, days: 10, pct: 0.2 });
  });
  it("returns no days for a period that has not started", () => {
    expect(ibadahSummary([], monthPeriod("2027-01"), "2026-12-09").days).toBe(0);
  });
  it("only shows extra habits that have records", () => {
    const s = ibadahSummary([hab("2026-03-01", "Tarawih")], monthPeriod("2026-03"), "2026-03-10");
    expect(s.perHabit.map((h) => h.habit)).toContain("Tarawih");
    expect(ibadahSummary([], monthPeriod("2026-03"), "2026-03-10").perHabit.map((h) => h.habit)).not.toContain("Tarawih");
  });
  it("counts a streak of perfect days back from today", () => {
    const perfect = (d: string) => PRAYERS.map((p) => hab(d, p));
    const items = [...perfect("2026-03-08"), ...perfect("2026-03-09"), ...perfect("2026-03-10"), ...PRAYERS.slice(0, 4).map((p) => hab("2026-03-07", p))];
    expect(ibadahSummary(items, ALL_TIME, "2026-03-10").streak).toBe(3);
  });
  it("keeps the streak alive when today is not complete yet", () => {
    const perfect = (d: string) => PRAYERS.map((p) => hab(d, p));
    const items = [...perfect("2026-03-08"), ...perfect("2026-03-09"), hab("2026-03-10", "Shubuh")];
    expect(ibadahSummary(items, ALL_TIME, "2026-03-10").streak).toBe(2);
  });
  it("ignores undone records for the streak", () => {
    const items = PRAYERS.map((p) => hab("2026-03-10", p, false));
    expect(ibadahSummary(items, ALL_TIME, "2026-03-10").streak).toBe(0);
  });
});

describe("dailySummary", () => {
  it("counts pillars and productive share from reality slots", () => {
    const real = emptySlots();
    real[0] = { pillar: "Productive", activity: "work" };
    real[1] = { pillar: "Productive", activity: "" };
    real[2] = { pillar: "Rest", activity: "nap" };
    const rows: Entity<"daily">[] = [{ ...meta, date: "2026-03-01", plan: emptySlots(), planNote: "", real, realNote: "" }];
    const s = dailySummary(rows, monthPeriod("2026-03"));
    expect(s.logged).toBe(1);
    expect(s.slots).toBe(3);
    expect(s.productiveShare).toBeCloseTo(2 / 3);
    expect(dailySummary(rows, monthPeriod("2026-04")).logged).toBe(0);
  });
});

describe("book / wishlist / task / monthly summaries", () => {
  const book = (o: Partial<Entity<"book">>): Entity<"book"> => ({
    ...meta, title: "t", author: "", source: "Buy", pages: 100, status: "Finished", rating: 4, genre: "", startDate: "", endDate: "2026-03-10", essence: "", ...o,
  });
  it("counts finished books by end date and averages only rated ones", () => {
    const s = bookSummary([book({}), book({ pages: 50, rating: 0 }), book({ endDate: "2026-05-01" }), book({ status: "Reading", endDate: "" })], monthPeriod("2026-03"));
    expect(s).toMatchObject({ finished: 2, pages: 150, avgRating: 4 });
    expect(s.reading).toHaveLength(1);
  });
  it("includes finished books without an end date only for all time", () => {
    const rows = [book({ endDate: "" })];
    expect(bookSummary(rows, monthPeriod("2026-03")).finished).toBe(0);
    expect(bookSummary(rows, ALL_TIME).finished).toBe(1);
    expect(bookSummary(rows, yearPeriod(2026)).finished).toBe(0);
  });
  it("sums pending wishlist and flags unpriced items", () => {
    const w = (o: Partial<Entity<"wishlist">>): Entity<"wishlist"> => ({ ...meta, item: "i", category: "", date: "2026-03-01", price: 10, bought: false, realDate: "", realPrice: null, note: "", ...o });
    const s = wishlistSummary([w({}), w({ price: null }), w({ bought: true, realDate: "2026-03-05", realPrice: 7 })], monthPeriod("2026-03"));
    expect(s).toMatchObject({ pendingCount: 2, pendingTotal: 10, unpriced: 1, boughtCount: 1, boughtSpent: 7 });
  });
  it("finds overdue and upcoming tasks", () => {
    const t = (o: Partial<Entity<"task">>): Entity<"task"> => ({ ...meta, title: "t", due: "", status: "todo", priority: "low", note: "", ...o });
    const s = taskSummary([t({ due: "2026-03-01" }), t({ due: "2026-03-12" }), t({ due: "2026-03-30" }), t({ due: "2026-03-01", status: "done" }), t({})], "2026-03-10");
    expect(s.open).toBe(4);
    expect(s.overdue).toHaveLength(1);
    expect(s.upcoming.map((x) => x.due)).toEqual(["2026-03-12"]);
    expect(s.done).toBe(1);
  });
  it("reads monthly targets and ignores blank ones", () => {
    const rows: Entity<"monthly">[] = [{ ...meta, month: "2026-03", summary: "", targets: [{ text: "a", done: true }, { text: "b", done: false }, { text: "  ", done: true }] }];
    expect(monthlyTargets(rows, "2026-03")).toMatchObject({ total: 2, done: 1 });
    expect(monthlyTargets(rows, "2026-04")).toMatchObject({ total: 0, done: 0 });
  });
});
