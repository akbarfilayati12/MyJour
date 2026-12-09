/** Empty data, blank/odd dates and period-boundary cases for every aggregate function. */
import { describe, expect, it } from "vitest";
import {
  ALL_TIME,
  bookSummary,
  dailySummary,
  financeByMonth,
  financeSummary,
  ibadahSummary,
  inPeriod,
  monthPeriod,
  monthlyTargets,
  taskSummary,
  wishlistSummary,
  yearPeriod,
} from "./aggregate";
import { PRAYERS, type Entity } from "./schema";

const meta = { id: "x", createdAt: 0, updatedAt: 0 };
const hab = (date: string, habit: string, done = true): Entity<"ibadah"> => ({ ...meta, id: `${date}_${habit}`, date, habit, done });

describe("empty data: nothing crashes and every figure is zero", () => {
  const periods = [ALL_TIME, monthPeriod("2026-12"), yearPeriod(2026)];

  it.each(periods)("financeSummary ($label)", (p) => {
    expect(financeSummary([], p)).toEqual({ income: 0, outcome: 0, saving: 0, net: 0, byCategory: [], byPlatform: [] });
  });
  it("financeByMonth returns 12 zero rows", () => {
    const rows = financeByMonth([], 2026);
    expect(rows).toHaveLength(12);
    expect(rows.map((r) => r.key)).toEqual(Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`));
    expect(rows.every((r) => r.income === 0 && r.outcome === 0 && r.saving === 0)).toBe(true);
  });
  it.each(periods)("ibadahSummary ($label) has no streak and 0%", (p) => {
    const s = ibadahSummary([], p, "2026-12-09");
    expect(s.streak).toBe(0);
    expect(s.prayerPct).toBe(0);
    expect(s.perHabit.every((h) => h.done === 0 && h.pct === 0)).toBe(true);
  });
  it("ibadahSummary over all time with no records counts zero days (not one)", () => {
    const s = ibadahSummary([], ALL_TIME, "2026-12-09");
    expect(s.days).toBe(0);
    expect(s.perHabit.every((h) => h.days === 0)).toBe(true);
  });
  it("dailySummary", () => {
    const s = dailySummary([], ALL_TIME);
    expect(s).toMatchObject({ logged: 0, slots: 0, productiveShare: 0 });
    expect(s.byPillar.map((p) => p.name)).toEqual(["Productive", "Unproductive", "Rest", "Health", "Study"]);
    expect(s.byPillar.every((p) => p.value === 0)).toBe(true);
  });
  it("bookSummary", () => {
    expect(bookSummary([], ALL_TIME)).toEqual({ finished: 0, pages: 0, avgRating: 0, reading: [] });
  });
  it("wishlistSummary", () => {
    expect(wishlistSummary([], ALL_TIME)).toEqual({ pendingCount: 0, pendingTotal: 0, unpriced: 0, boughtCount: 0, boughtSpent: 0 });
  });
  it("taskSummary", () => {
    expect(taskSummary([], "2026-12-09")).toEqual({ open: 0, overdue: [], upcoming: [], done: 0 });
  });
  it("monthlyTargets", () => {
    expect(monthlyTargets([], "2026-12")).toEqual({ total: 0, done: 0, targets: [] });
  });
});

describe("blank or inconsistent date values", () => {
  it("inPeriod treats a blank date as outside every period", () => {
    expect(inPeriod("", ALL_TIME)).toBe(false);
    expect(inPeriod("", monthPeriod("2026-12"))).toBe(false);
  });
  it("a finished book with no end date counts only for all time", () => {
    const b: Entity<"book"> = { ...meta, title: "t", author: "", source: "Buy", pages: 10, status: "Finished", rating: 0, genre: "", startDate: "", endDate: "", essence: "" };
    expect(bookSummary([b], ALL_TIME).finished).toBe(1);
    expect(bookSummary([b], yearPeriod(2026)).finished).toBe(0);
    expect(bookSummary([b], monthPeriod("2026-12")).avgRating).toBe(0);
  });
  it("a bought wish with no purchase date falls back to the wishlist date", () => {
    const w: Entity<"wishlist"> = { ...meta, item: "i", category: "", date: "2026-03-05", price: 100, bought: true, realDate: "", realPrice: null, note: "Pinjam" };
    expect(wishlistSummary([w], monthPeriod("2026-03"))).toMatchObject({ boughtCount: 1, boughtSpent: 100 });
    expect(wishlistSummary([w], monthPeriod("2026-04")).boughtCount).toBe(0);
  });
  it("tasks without a due date are open but never overdue or upcoming", () => {
    const t: Entity<"task"> = { ...meta, title: "t", due: "", status: "todo", priority: "low", note: "" };
    expect(taskSummary([t], "2026-12-09")).toMatchObject({ open: 1, overdue: [], upcoming: [] });
  });
  it("a due date equal to today is upcoming, not overdue; day 7 is included, day 8 is not", () => {
    const t = (due: string): Entity<"task"> => ({ ...meta, title: due, due, status: "todo", priority: "low", note: "" });
    const s = taskSummary([t("2026-12-09"), t("2026-12-16"), t("2026-12-17"), t("2026-12-08")], "2026-12-09");
    expect(s.overdue.map((x) => x.due)).toEqual(["2026-12-08"]);
    expect(s.upcoming.map((x) => x.due)).toEqual(["2026-12-09", "2026-12-16"]);
  });
  it("financeByMonth ignores other years and blank dates", () => {
    const f = (date: string): Entity<"finance"> => ({ ...meta, date, type: "income", amount: 5, platform: "", category: "x", note: "" });
    const rows = financeByMonth([f("2025-12-31"), f("2027-01-01"), f("2026-12-31")], 2026);
    expect(rows[11].income).toBe(5);
    expect(rows.reduce((n, r) => n + r.income, 0)).toBe(5);
  });
});

describe("fallbacks for missing details", () => {
  const out = (over: Partial<Entity<"finance">>): Entity<"finance"> => ({ ...meta, date: "2026-03-01", type: "outcome", amount: 100, platform: "Cash", category: "Food", note: "", ...over });

  it("groups outcome with no category or platform under 'Uncategorised' and 'Unknown'", () => {
    const s = financeSummary([out({ category: "", platform: "", amount: 70 }), out({ category: "", platform: "", amount: 30 }), out({ amount: 5 })], ALL_TIME);
    expect(s.byCategory).toContainEqual({ name: "Uncategorised", value: 100 });
    expect(s.byPlatform).toContainEqual({ name: "Unknown", value: 100 });
    expect(s.outcome).toBe(105);
  });
  it("income and saving never appear in the outcome breakdown", () => {
    const s = financeSummary([out({ type: "income", category: "Salary" }), out({ type: "saving", category: "Tabungan" })], ALL_TIME);
    expect(s.byCategory).toEqual([]);
    expect(s.byPlatform).toEqual([]);
  });
  it("counts a bought wish at the price paid, else the expected price, else nothing", () => {
    const w = (over: Partial<Entity<"wishlist">>): Entity<"wishlist"> => ({ ...meta, item: "i", category: "", date: "2026-03-01", price: null, bought: true, realDate: "2026-03-02", realPrice: null, note: "", ...over });
    expect(wishlistSummary([w({ realPrice: 80, price: 100 })], ALL_TIME).boughtSpent).toBe(80);
    expect(wishlistSummary([w({ realPrice: null, price: 100 })], ALL_TIME).boughtSpent).toBe(100);
    expect(wishlistSummary([w({ realPrice: null, price: null })], ALL_TIME)).toMatchObject({ boughtCount: 1, boughtSpent: 0 });
    expect(wishlistSummary([w({ realPrice: 0, price: 100 })], ALL_TIME).boughtSpent).toBe(0); // a free item stays free
  });
  it("counts each pillar once per slot and ignores slots with an activity but no pillar", () => {
    const blank = { pillar: "" as const, activity: "" };
    const d: Entity<"daily"> = { ...meta, id: "d", date: "2026-03-01", plan: [blank, blank, blank, blank, blank], planNote: "", realNote: "", real: [{ pillar: "Study", activity: "" }, { pillar: "Study", activity: "x" }, { pillar: "Rest", activity: "" }, { pillar: "", activity: "free text" }, blank] };
    const s = dailySummary([d], ALL_TIME);
    expect(s.slots).toBe(3);
    expect(s.byPillar.find((p) => p.name === "Study")!.value).toBe(2);
    expect(s.byPillar.find((p) => p.name === "Rest")!.value).toBe(1);
    expect(s.logged).toBe(1);
  });
});

describe("period boundaries", () => {
  it("builds exact month ranges including leap February", () => {
    expect(monthPeriod("2028-02")).toMatchObject({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthPeriod("2026-02").to).toBe("2026-02-28");
    expect(monthPeriod("2026-12").to).toBe("2026-12-31");
    expect(yearPeriod(2026)).toMatchObject({ from: "2026-01-01", to: "2026-12-31" });
  });
  it("inPeriod is inclusive on both edges and exclusive outside", () => {
    const p = monthPeriod("2026-03");
    expect(inPeriod("2026-03-01", p)).toBe(true);
    expect(inPeriod("2026-03-31", p)).toBe(true);
    expect(inPeriod("2026-02-28", p)).toBe(false);
    expect(inPeriod("2026-04-01", p)).toBe(false);
  });
});

describe("ibadahSummary edge cases", () => {
  it("counts days from the first record, whether it was done or not", () => {
    const s = ibadahSummary([hab("2026-03-01", "Isya", false)], ALL_TIME, "2026-03-04");
    expect(s.days).toBe(4);
  });
  it("a period that ended before today uses its own last day", () => {
    expect(ibadahSummary([], monthPeriod("2026-02"), "2026-12-09").days).toBe(28);
  });
  it("on the first day of a period exactly one day has elapsed", () => {
    expect(ibadahSummary([], monthPeriod("2026-12"), "2026-12-01").days).toBe(1);
  });
  it("duplicate records for the same habit/day are each counted as stored (ids are unique per day+habit upstream)", () => {
    const s = ibadahSummary([hab("2026-03-01", "Isya"), { ...hab("2026-03-01", "Isya"), id: "dup" }], monthPeriod("2026-03"), "2026-03-02");
    expect(s.perHabit.find((h) => h.habit === "Isya")!.done).toBe(2);
  });
  it("habits outside the known list are ignored for percentages", () => {
    const s = ibadahSummary([hab("2026-03-01", "Mystery")], monthPeriod("2026-03"), "2026-03-02");
    expect(s.perHabit.map((h) => h.habit)).not.toContain("Mystery");
    expect(s.prayerPct).toBe(0);
  });
  it("a missing prayer on one day breaks the streak at that day", () => {
    const perfect = (d: string) => PRAYERS.map((p) => hab(d, p));
    const items = [...perfect("2026-03-10"), ...PRAYERS.slice(1).map((p) => hab("2026-03-09", p)), ...perfect("2026-03-08")];
    expect(ibadahSummary(items, ALL_TIME, "2026-03-10").streak).toBe(1);
  });
  it("the streak crosses a month and year boundary", () => {
    const perfect = (d: string) => PRAYERS.map((p) => hab(d, p));
    const items = [...perfect("2025-12-31"), ...perfect("2026-01-01"), ...perfect("2026-01-02")];
    expect(ibadahSummary(items, ALL_TIME, "2026-01-02").streak).toBe(3);
  });
});

describe("dailySummary edge cases", () => {
  const blank = { pillar: "" as const, activity: "" };
  const day = (date: string, real: Entity<"daily">["real"]): Entity<"daily"> => ({ ...meta, id: date, date, plan: [blank, blank, blank, blank, blank], planNote: "", real, realNote: "" });
  it("an activity without a pillar counts as a logged day but adds no pillar slot", () => {
    const s = dailySummary([day("2026-03-01", [{ pillar: "", activity: "read" }, blank, blank, blank, blank])], monthPeriod("2026-03"));
    expect(s).toMatchObject({ logged: 1, slots: 0, productiveShare: 0 });
  });
  it("a day with only blank slots is not logged", () => {
    expect(dailySummary([day("2026-03-01", [blank, blank, blank, blank, blank])], ALL_TIME).logged).toBe(0);
  });
  it("whitespace-only activity does not count as logged", () => {
    expect(dailySummary([day("2026-03-01", [{ pillar: "", activity: "   " }, blank, blank, blank, blank])], ALL_TIME).logged).toBe(0);
  });
});
