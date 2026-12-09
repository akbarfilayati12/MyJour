/** Validation rules, with emphasis on the inconsistent date formats found in the Excel workbook. */
import { describe, expect, it } from "vitest";
import {
  COLLECTIONS,
  HABITS,
  HABITS_CORE,
  HABITS_EXTRA,
  PRAYERS,
  TIME_SLOTS,
  backupFileName,
  crossFieldErrors,
  emptySlots,
  fullSchemas,
  inputSchemas,
} from "./schema";

const finance = { date: "2026-03-01", type: "outcome", amount: 1000, platform: "Gopay", category: "Kebutuhan", note: "" };
const book = { title: "t", author: "", source: "Buy", pages: 100, status: "Reading", rating: 0, genre: "", startDate: "", endDate: "", essence: "" };
const wish = { item: "i", category: "", date: "2026-03-01", price: null, bought: false, realDate: "", realPrice: null, note: "" };
const task = { title: "t", due: "", status: "todo", priority: "low", note: "" };

describe("date formats accepted by the app (strict ISO yyyy-mm-dd, real calendar days only)", () => {
  it.each(["2026-03-01", "2028-02-29", "2026-12-31", "2026-01-01"])("accepts %s", (d) => {
    expect(inputSchemas.finance.safeParse({ ...finance, date: d }).success).toBe(true);
  });

  // The workbook displays dates as d/m/yyyy, d/m/yy and dd/mm/yy; none of those may be stored as text.
  it.each([
    ["d/m/yyyy", "1/3/2026"],
    ["dd/mm/yyyy", "01/03/2026"],
    ["d/m/yy", "1/3/26"],
    ["dd/mm/yy", "01/03/26"],
    ["US order", "03/01/2026"],
    ["unpadded ISO", "2026-3-1"],
    ["slashes", "2026/03/01"],
    ["ISO with time", "2026-03-01T10:00:00Z"],
    ["leading space", " 2026-03-01"],
    ["trailing space", "2026-03-01 "],
    ["Feb 29 in a common year", "2026-02-29"],
    ["Feb 30", "2026-02-30"],
    ["month 13", "2026-13-01"],
    ["month 00", "2026-00-10"],
    ["day 00", "2026-03-00"],
    ["Apr 31", "2026-04-31"],
    ["text in a date column", "Pinjam"],
    ["empty", ""],
  ])("rejects %s (%j)", (_label, d) => {
    expect(inputSchemas.finance.safeParse({ ...finance, date: d }).success).toBe(false);
  });

  it("optional date fields accept an empty string but still reject text and wrong formats", () => {
    expect(inputSchemas.book.safeParse({ ...book, endDate: "" }).success).toBe(true);
    expect(inputSchemas.book.safeParse({ ...book, endDate: "Pinjam" }).success).toBe(false);
    expect(inputSchemas.wishlist.safeParse({ ...wish, realDate: "19/04/26" }).success).toBe(false);
    expect(inputSchemas.task.safeParse({ ...task, due: "31/12/2026" }).success).toBe(false);
    expect(inputSchemas.task.safeParse({ ...task, due: "2026-12-31" }).success).toBe(true);
  });

  it.each([["2026-12", true], ["2026-01", true], ["2026-13", false], ["2026-00", false], ["2026-1", false], ["26-12", false], ["", false], ["2026-12-01", false]])(
    "month key %j → %s",
    (m, ok) => expect(inputSchemas.monthly.safeParse({ month: m, targets: [], summary: "" }).success).toBe(ok),
  );
});

describe("finance rules", () => {
  it("trims text fields", () => {
    const r = inputSchemas.finance.parse({ ...finance, platform: "  Gopay ", category: " X ", note: " n " });
    expect(r).toMatchObject({ platform: "Gopay", category: "X", note: "n" });
  });
  it.each([[0], [-1], [NaN], [null], [undefined], ["1000"]])("rejects amount %j", (amount) => {
    expect(inputSchemas.finance.safeParse({ ...finance, amount }).success).toBe(false);
  });
  it("rejects a blank category and an unknown type", () => {
    expect(inputSchemas.finance.safeParse({ ...finance, category: "   " }).success).toBe(false);
    expect(inputSchemas.finance.safeParse({ ...finance, type: "gift" }).success).toBe(false);
  });
  it("gives a helpful message for a missing amount", () => {
    const r = inputSchemas.finance.safeParse({ ...finance, amount: null });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe("Enter an amount");
  });
});

describe("book rules", () => {
  it.each([[0], [-5], [1.5]])("rejects pages %j", (pages) => expect(inputSchemas.book.safeParse({ ...book, pages }).success).toBe(false));
  it("allows unknown pages (null)", () => expect(inputSchemas.book.safeParse({ ...book, pages: null }).success).toBe(true));
  it.each([[-1], [6], [2.5]])("rejects rating %j", (rating) => expect(inputSchemas.book.safeParse({ ...book, rating }).success).toBe(false));
  it.each([[0], [3], [5]])("accepts rating %j", (rating) => expect(inputSchemas.book.safeParse({ ...book, rating }).success).toBe(true));
  it("rejects an unknown status or source and an empty title", () => {
    expect(inputSchemas.book.safeParse({ ...book, status: "Process" }).success).toBe(false);
    expect(inputSchemas.book.safeParse({ ...book, source: "Gift" }).success).toBe(false);
    expect(inputSchemas.book.safeParse({ ...book, title: " " }).success).toBe(false);
  });
});

describe("wishlist, task, ibadah, daily", () => {
  it("wishlist prices may be null but not negative", () => {
    expect(inputSchemas.wishlist.safeParse(wish).success).toBe(true);
    expect(inputSchemas.wishlist.safeParse({ ...wish, price: -1 }).success).toBe(false);
    expect(inputSchemas.wishlist.safeParse({ ...wish, realPrice: -1 }).success).toBe(false);
    expect(inputSchemas.wishlist.safeParse({ ...wish, item: "" }).success).toBe(false);
  });
  it("task enums are enforced", () => {
    expect(inputSchemas.task.safeParse({ ...task, status: "doing", priority: "high" }).success).toBe(true);
    expect(inputSchemas.task.safeParse({ ...task, status: "finished" }).success).toBe(false);
    expect(inputSchemas.task.safeParse({ ...task, priority: "urgent" }).success).toBe(false);
  });
  it("ibadah needs a habit and a boolean", () => {
    expect(inputSchemas.ibadah.safeParse({ date: "2026-03-01", habit: "Isya", done: true }).success).toBe(true);
    expect(inputSchemas.ibadah.safeParse({ date: "2026-03-01", habit: " ", done: true }).success).toBe(false);
    expect(inputSchemas.ibadah.safeParse({ date: "2026-03-01", habit: "Isya", done: "yes" }).success).toBe(false);
  });
  it("daily needs exactly five slots with a known pillar", () => {
    const base = { date: "2026-03-01", plan: emptySlots(), planNote: "", real: emptySlots(), realNote: "" };
    expect(inputSchemas.daily.safeParse(base).success).toBe(true);
    expect(inputSchemas.daily.safeParse({ ...base, plan: emptySlots().slice(0, 4) }).success).toBe(false);
    expect(inputSchemas.daily.safeParse({ ...base, real: [...emptySlots().slice(0, 4), { pillar: "Lazy", activity: "" }] }).success).toBe(false);
  });
});

describe("stored records", () => {
  it("require id, createdAt and updatedAt on top of the input fields", () => {
    expect(fullSchemas.finance.safeParse(finance).success).toBe(false);
    expect(fullSchemas.finance.safeParse({ ...finance, id: "a", createdAt: 1, updatedAt: 2 }).success).toBe(true);
    expect(fullSchemas.finance.safeParse({ ...finance, id: "", createdAt: 1, updatedAt: 2 }).success).toBe(false);
  });
  it("strip unknown keys", () => {
    const r = fullSchemas.finance.parse({ ...finance, id: "a", createdAt: 1, updatedAt: 2, hacker: "x" });
    expect("hacker" in r).toBe(false);
  });
});

describe("cross-field rules", () => {
  it("book: end date before start date is an error; equal or missing dates are fine", () => {
    expect(crossFieldErrors("book", { ...book, status: "Finished", startDate: "2026-03-10", endDate: "2026-03-01" } as never).endDate).toBeTruthy();
    expect(crossFieldErrors("book", { ...book, startDate: "2026-03-10", endDate: "2026-03-10" } as never)).toEqual({});
    expect(crossFieldErrors("book", { ...book, startDate: "", endDate: "2026-03-10" } as never)).toEqual({});
    expect(crossFieldErrors("book", { ...book, startDate: "2026-03-10", endDate: "" } as never)).toEqual({});
  });
  it("wishlist: purchase date before the wish date is an error", () => {
    expect(crossFieldErrors("wishlist", { ...wish, bought: true, realDate: "2026-02-01" } as never).realDate).toBeTruthy();
    expect(crossFieldErrors("wishlist", { ...wish, bought: true, realDate: "2026-03-01" } as never)).toEqual({});
    expect(crossFieldErrors("wishlist", { ...wish, realDate: "" } as never)).toEqual({});
  });
  it("other collections have no cross-field rules", () => {
    expect(crossFieldErrors("task", task as never)).toEqual({});
    expect(crossFieldErrors("finance", finance as never)).toEqual({});
  });
});

describe("constants and helpers", () => {
  it("lists the seven collections once each", () => {
    expect([...COLLECTIONS].sort()).toEqual(["book", "daily", "finance", "ibadah", "monthly", "task", "wishlist"]);
  });
  it("HABITS is the core list plus the additional list, with five prayers", () => {
    expect(PRAYERS).toHaveLength(5);
    expect(HABITS).toEqual([...HABITS_CORE, ...HABITS_EXTRA]);
    expect(new Set(HABITS).size).toBe(HABITS.length);
  });
  it("emptySlots gives five independent blank slots", () => {
    const a = emptySlots();
    expect(a).toHaveLength(TIME_SLOTS.length);
    a[0].activity = "changed";
    expect(emptySlots()[0].activity).toBe("");
  });
  it("names backup files by local date", () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe("myjour-backup-20260105.json");
    expect(backupFileName(new Date(2026, 11, 31))).toBe("myjour-backup-20261231.json");
  });
});
