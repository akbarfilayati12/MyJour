import { beforeEach, describe, expect, it } from "vitest";
import { searchRows, sortRows, type Column } from "../components/DataList";
import { csvCell, toCSV } from "./csv";
import { addDays, addMonths, daysBetween, daysInMonth, fmtDate, monthKey } from "./format";
import { createLocalRepo } from "./localRepo";
import { crossFieldErrors, fullSchemas, inputSchemas, type Entity } from "./schema";

describe("search and sort", () => {
  type R = { name: string; n: number | "" };
  const rows: R[] = [{ name: "Grab to office", n: 15 }, { name: "gojek", n: 9 }, { name: "Lunch", n: "" }, { name: "Grab home", n: 20 }];
  const col: Column<R> = { key: "n", label: "N", value: (r) => r.n };
  it("matches every token, case-insensitively", () => {
    expect(searchRows(rows, "grab OFFICE", (r) => r.name)).toHaveLength(1);
    expect(searchRows(rows, "  ", (r) => r.name)).toHaveLength(4);
    expect(searchRows(rows, "zzz", (r) => r.name)).toHaveLength(0);
  });
  it("sorts numbers numerically, not as text", () => {
    expect(sortRows(rows, col, "asc").map((r) => r.n)).toEqual([9, 15, 20, ""]);
  });
  it("keeps empty values last in both directions", () => {
    expect(sortRows(rows, col, "desc").map((r) => r.n)).toEqual([20, 15, 9, ""]);
  });
  it("does not mutate the input", () => {
    const copy = [...rows];
    sortRows(rows, col, "asc");
    expect(rows).toEqual(copy);
  });
});

describe("dates", () => {
  it("does date math without timezone drift", () => {
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-03-01", "2026-03-10")).toBe(9);
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(monthKey("2026-07-15")).toBe("2026-07");
    expect(fmtDate("")).toBe("–");
  });
});

describe("schemas", () => {
  const base = { date: "2026-03-01", type: "outcome", amount: 1000, platform: " Gopay ", category: " Kebutuhan ", note: "" };
  it("accepts a valid transaction and trims text", () => {
    const r = inputSchemas.finance.parse(base);
    expect(r.platform).toBe("Gopay");
    expect(r.category).toBe("Kebutuhan");
  });
  it("rejects bad amounts, dates and missing category", () => {
    expect(inputSchemas.finance.safeParse({ ...base, amount: 0 }).success).toBe(false);
    expect(inputSchemas.finance.safeParse({ ...base, amount: NaN }).success).toBe(false);
    expect(inputSchemas.finance.safeParse({ ...base, amount: null }).success).toBe(false);
    expect(inputSchemas.finance.safeParse({ ...base, date: "2026-02-30" }).success).toBe(false);
    expect(inputSchemas.finance.safeParse({ ...base, date: "01/03/2026" }).success).toBe(false);
    expect(inputSchemas.finance.safeParse({ ...base, category: "  " }).success).toBe(false);
    expect(inputSchemas.finance.safeParse({ ...base, type: "gift" }).success).toBe(false);
  });
  it("requires bookkeeping fields on stored records", () => {
    expect(fullSchemas.finance.safeParse(base).success).toBe(false);
    expect(fullSchemas.finance.safeParse({ ...base, id: "a", createdAt: 1, updatedAt: 1 }).success).toBe(true);
  });
  it("flags end dates before start dates", () => {
    const book = inputSchemas.book.parse({ title: "t", author: "", source: "Buy", pages: null, status: "Finished", rating: 0, genre: "", startDate: "2026-03-10", endDate: "2026-03-01", essence: "" });
    expect(crossFieldErrors("book", book).endDate).toBeTruthy();
  });
});

describe("csv", () => {
  it("quotes special characters and neutralises spreadsheet formulas", () => {
    expect(csvCell('a,b "c"')).toBe('"a,b ""c"""');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
  });
  it("builds rows with a header", () => {
    expect(toCSV([{ a: 1, b: "x" }, { a: 2, b: "y" }])).toBe("a,b\r\n1,x\r\n2,y");
    expect(toCSV([])).toBe("");
  });
});

describe("local repo", () => {
  beforeEach(() => localStorage.clear());
  const entity = (id: string, amount: number): Entity<"finance"> => ({
    id, createdAt: 1, updatedAt: 1, date: "2026-03-01", type: "outcome", amount, platform: "", category: "x", note: "",
  });
  it("stores, updates, removes and notifies subscribers", async () => {
    const repo = createLocalRepo();
    const seen: number[][] = [];
    const unsub = repo.subscribe("finance", (items) => seen.push(items.map((i) => i.amount)), () => {});
    await repo.put("finance", entity("a", 1));
    await repo.put("finance", entity("a", 2));
    await repo.putMany("finance", [entity("b", 3), entity("c", 4)]);
    await repo.remove("finance", "a");
    unsub();
    await repo.put("finance", entity("d", 5));
    expect(seen).toEqual([[], [1], [2], [2, 3, 4], [3, 4]]);
  });
  it("persists across repo instances and can be cleared", async () => {
    await createLocalRepo().put("finance", entity("a", 1));
    let got: unknown[] = [];
    const repo = createLocalRepo();
    repo.subscribe("finance", (i) => (got = i), () => {});
    expect(got).toHaveLength(1);
    await repo.clearAll!();
    expect(got).toHaveLength(0);
  });
  it("survives corrupted storage", () => {
    localStorage.setItem("myjour:v1:finance", "{not json");
    let got: unknown[] = [1];
    createLocalRepo().subscribe("finance", (i) => (got = i), () => {});
    expect(got).toEqual([]);
  });
});
