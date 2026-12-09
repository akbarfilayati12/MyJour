/**
 * Reconciles the app's calculations with the ORIGINAL Excel workbook.
 *
 * Expected figures come from `data/excel-fixture.json`, produced by `scripts/export_excel_fixture.py`
 * (git-ignored: it holds personal data). Two kinds of expectations are used:
 *   - "Excel cached": values Excel itself computed (Dashboard sums, IBADAH Total column)
 *   - "recomputed": figures recounted from the raw cells, independent of the app code
 * If the fixture is absent the suite is skipped.
 */
import { describe, expect, it } from "vitest";
import {
  ALL_TIME,
  bookSummary,
  dailySummary,
  financeByMonth,
  financeSummary,
  ibadahSummary,
  monthPeriod,
  wishlistSummary,
} from "./aggregate";
import { daysInMonth } from "./format";
import { fullSchemas, type CollectionName, type Entity } from "./schema";

type Money = { income?: number; outcome?: number; saving?: number };
interface Fixture {
  dateDisplayFormats: Record<string, string[]>;
  collections: Record<string, Record<string, unknown>[]>;
  excel: {
    dashboardCached: { income: number; outcome: number; savings: number; bookCount: number; pages: number };
    finance: {
      rows: number;
      recomputed: { income: number; outcome: number; saving: number };
      byMonthByDate: Record<string, Money>;
      byMonthByLabel: Record<string, Money>;
      labelMismatch: { row: number; type: string; amount: number; label: string; dateMonth: string }[];
      outcomeByCategory: Record<string, number>;
    };
    ibadah: { cachedTotal: Record<string, Record<string, number>>; recountedTrue: Record<string, Record<string, number>> };
    daily: { rows: number; logged: number; pillarCounts: Record<string, number> };
    book: { rows: number; finished: number; reading: number; pagesAll: number; pagesFinished: number; avgRating: number };
    wishlist: {
      rows: number; pendingCount: number; pendingTotal: number; boughtCount: number;
      boughtSpent: number; priceAll: number; unpricedPending: number;
    };
  };
}

const found = import.meta.glob<Fixture>("../../../data/excel-fixture.json", { eager: true, import: "default" });
const fixture = Object.values(found)[0];

describe("Excel reconciliation", () => {
  if (!fixture) {
    it.skip("fixture missing: run scripts/export_excel_fixture.py to enable", () => {});
    return;
  }
  const fin = fixture.collections.finance as unknown as Entity<"finance">[];
  const ibadah = fixture.collections.ibadah as unknown as Entity<"ibadah">[];
  const daily = fixture.collections.daily as unknown as Entity<"daily">[];
  const books = fixture.collections.book as unknown as Entity<"book">[];
  const wish = fixture.collections.wishlist as unknown as Entity<"wishlist">[];
  const x = fixture.excel;

  describe("data shape and dates", () => {
    it.each(Object.keys(fixture.collections))("every %s row is valid under the app schema", (name) => {
      const schema = fullSchemas[name as CollectionName];
      const bad = fixture.collections[name].filter((r) => !schema.safeParse(r).success);
      expect(bad).toHaveLength(0);
    });

    it("row counts match the workbook", () => {
      expect(fin).toHaveLength(x.finance.rows);
      expect(fin).toHaveLength(340);
      expect(daily).toHaveLength(365);
      expect(books).toHaveLength(x.book.rows);
      expect(wish).toHaveLength(x.wishlist.rows);
    });

    it("the workbook mixes several date display formats, yet every date normalises to strict ISO", () => {
      const formats = new Set(Object.values(fixture.dateDisplayFormats).flat());
      expect(formats.size).toBeGreaterThanOrEqual(3); // d/m/yyyy, d/m/yy, dd/mm/yy
      const iso = /^\d{4}-\d{2}-\d{2}$/;
      const dates = [...fin.map((r) => r.date), ...daily.map((r) => r.date), ...ibadah.map((r) => r.date), ...books.flatMap((b) => [b.startDate, b.endDate]), ...wish.flatMap((w) => [w.date, w.realDate])];
      expect(dates.filter((d) => d !== "").every((d) => iso.test(d))).toBe(true);
    });

    it("DAILY covers 2026-01-01..2026-12-31 once each, in order", () => {
      expect(daily[0].date).toBe("2026-01-01");
      expect(daily.at(-1)!.date).toBe("2026-12-31");
      expect(new Set(daily.map((d) => d.date)).size).toBe(365);
      expect(daily.map((d) => d.date)).toEqual([...daily.map((d) => d.date)].sort());
    });

    it("text in a date column ('Pinjam') does not become a date", () => {
      const borrowed = wish.filter((w) => w.note === "Pinjam");
      expect(borrowed).toHaveLength(2);
      expect(borrowed.every((w) => w.realDate === "")).toBe(true);
    });
  });

  describe("FINANCE", () => {
    const all = financeSummary(fin, ALL_TIME);

    it("totals equal the Excel Dashboard (cached SUM formulas)", () => {
      expect(all.income).toBe(x.dashboardCached.income);
      expect(all.outcome).toBe(x.dashboardCached.outcome);
      expect(all.saving).toBe(x.dashboardCached.savings);
      expect(all.income).toBe(29_412_000);
      expect(all.outcome).toBe(22_992_590);
      expect(all.saving).toBe(8_000_000);
    });

    it("totals equal the figures recounted from raw cells", () => {
      expect(all.income).toBe(x.finance.recomputed.income);
      expect(all.outcome).toBe(x.finance.recomputed.outcome);
      expect(all.saving).toBe(x.finance.recomputed.saving);
      expect(all.net).toBe(x.finance.recomputed.income - x.finance.recomputed.outcome);
    });

    it("each month of 2026 matches (month taken from the DATE column)", () => {
      for (const row of financeByMonth(fin, 2026)) {
        const e = x.finance.byMonthByDate[row.key] ?? {};
        expect(row.income, `${row.key} income`).toBe(e.income ?? 0);
        expect(row.outcome, `${row.key} outcome`).toBe(e.outcome ?? 0);
        expect(row.saving, `${row.key} saving`).toBe(e.saving ?? 0);
      }
    });

    it("outcome by category matches", () => {
      const app = Object.fromEntries(all.byCategory.map((c) => [c.name, c.value]));
      expect(app).toEqual(x.finance.outcomeByCategory);
    });

    it("documents a data-quality difference: Excel's MONTH label disagrees with DATE on one row", () => {
      expect(x.finance.labelMismatch).toEqual([{ row: 305, type: "outcome", amount: 45_000, label: "November", dateMonth: "2026-10" }]);
      const byDate = x.finance.byMonthByDate;
      const byLabel = x.finance.byMonthByLabel;
      expect((byLabel["2026-11"].outcome ?? 0) - (byDate["2026-11"].outcome ?? 0)).toBe(45_000);
      expect((byDate["2026-10"].outcome ?? 0) - (byLabel["2026-10"].outcome ?? 0)).toBe(45_000);
      // The app follows the real date, so October includes that 45,000.
      expect(financeSummary(fin, monthPeriod("2026-10")).outcome).toBe(byDate["2026-10"].outcome);
    });

    it("flags the three identical transaction pairs found during the analysis", () => {
      const key = (r: Entity<"finance">) => [r.date, r.type, r.amount, r.platform, r.category, r.note.toLowerCase()].join("|");
      const counts = new Map<string, number>();
      for (const r of fin) counts.set(key(r), (counts.get(key(r)) ?? 0) + 1);
      expect([...counts.values()].filter((n) => n > 1)).toHaveLength(3);
    });
  });

  describe("IBADAH", () => {
    const months = Object.keys(x.ibadah.cachedTotal);
    // Excel bug: IBADAH!AH105 is COUNTIF(C94:AG94, TRUE) (points at July's blank row), so August Tahajud shows 0.
    const EXCEL_FORMULA_BUG = new Set(["2026-08|Tahajud"]);

    it("covers 12 months", () => expect(months).toHaveLength(12));

    it.each(months)("%s: per-habit counts equal the raw cells and Excel's Total column", (month) => {
      const s = ibadahSummary(ibadah, monthPeriod(month), "2026-12-31");
      expect(s.days).toBe(daysInMonth(month));
      for (const [habit, cached] of Object.entries(x.ibadah.cachedTotal[month])) {
        const app = s.perHabit.find((h) => h.habit === habit)?.done ?? 0;
        expect(app, `${month} ${habit} vs raw cells`).toBe(x.ibadah.recountedTrue[month][habit]);
        if (EXCEL_FORMULA_BUG.has(`${month}|${habit}`)) expect(app, `${month} ${habit} (Excel formula bug)`).not.toBe(cached);
        else expect(app, `${month} ${habit} vs Excel Total`).toBe(cached);
      }
    });

    it("the only disagreement with Excel's Total column is the Tahajud/August formula bug", () => {
      const diffs: string[] = [];
      for (const m of months) {
        for (const [h, cached] of Object.entries(x.ibadah.cachedTotal[m])) {
          if (cached !== x.ibadah.recountedTrue[m][h]) diffs.push(`${m}|${h}`);
        }
      }
      expect(diffs).toEqual(["2026-08|Tahajud"]);
      expect(x.ibadah.cachedTotal["2026-08"].Tahajud).toBe(0);
      expect(x.ibadah.recountedTrue["2026-08"].Tahajud).toBe(1);
    });
  });

  describe("DAILY", () => {
    const s = dailySummary(daily, ALL_TIME);
    it("days logged equals days with a Reality entry (365 minus the 28 blank days)", () => {
      expect(s.logged).toBe(x.daily.logged);
      expect(s.logged).toBe(337);
    });
    it("pillar counts match the raw Reality columns", () => {
      expect(Object.fromEntries(s.byPillar.filter((p) => p.value > 0).map((p) => [p.name, p.value]))).toEqual(x.daily.pillarCounts);
      expect(s.slots).toBe(1685);
      expect(s.productiveShare).toBeCloseTo(1193 / 1685, 10);
    });
  });

  describe("BOOK", () => {
    const s = bookSummary(books, ALL_TIME);
    it("finished + reading equals Excel's book count (Dashboard COUNTA)", () => {
      expect(s.finished + s.reading.length).toBe(x.dashboardCached.bookCount);
      expect(s.finished).toBe(x.book.finished);
      expect(s.reading).toHaveLength(x.book.reading);
    });
    it("page totals reconcile: Excel's Dashboard counts ALL books, the app counts finished ones", () => {
      const readingPages = s.reading.reduce((n, b) => n + (b.pages ?? 0), 0);
      expect(s.pages).toBe(x.book.pagesFinished);
      expect(s.pages + readingPages).toBe(x.dashboardCached.pages);
      expect(x.dashboardCached.pages).toBe(5320);
    });
    it("average rating counts rated finished books only", () => {
      expect(s.avgRating).toBeCloseTo(x.book.avgRating, 10);
    });
    it("a book titled with a number ('1984') is kept as text", () => {
      expect(books.some((b) => b.title === "1984")).toBe(true);
    });
  });

  describe("WISHLIST", () => {
    const s = wishlistSummary(wish, ALL_TIME);
    it("pending and bought figures match the raw cells", () => {
      expect(s.pendingCount).toBe(x.wishlist.pendingCount);
      expect(s.pendingTotal).toBe(x.wishlist.pendingTotal);
      expect(s.unpriced).toBe(x.wishlist.unpricedPending);
      expect(s.boughtCount).toBe(x.wishlist.boughtCount);
      expect(s.boughtSpent).toBe(x.wishlist.boughtSpent);
    });
    it("pending + bought expected prices add up to the sum of the PRICE column", () => {
      const boughtExpected = wish.filter((w) => w.bought).reduce((n, w) => n + (w.price ?? 0), 0);
      expect(s.pendingTotal + boughtExpected).toBe(x.wishlist.priceAll);
    });
  });
});
