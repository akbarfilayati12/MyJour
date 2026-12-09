/** Per-page search text, column sort values and filters. */
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { emptySlots } from "../lib/schema";
import { renderPage, seed } from "../test/render";
import { BookPage } from "./BookPage";
import { DailyPage } from "./DailyPage";
import { FinancePage } from "./FinancePage";
import { MonthlyPage } from "./MonthlyPage";
import { TaskPage } from "./TaskPage";
import { WishlistPage } from "./WishlistPage";

const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const firstCells = () => rows().map((r) => within(r).getAllByRole("cell")[0].textContent);
const sortBy = (user: Awaited<ReturnType<typeof renderPage>>["user"], column: RegExp) => user.click(within(screen.getByRole("table")).getByRole("button", { name: column }));
/** Sets the whole search text at once (typing key by key is needlessly slow here). */
const search = (text: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value: text } });

describe("DailyPage columns and search", () => {
  const slots = (items: Array<[string, string]>) => emptySlots().map((s, i) => (items[i] ? { pillar: items[i][0], activity: items[i][1] } : s));
  const seedDays = () =>
    seed("daily", [
      { id: "2026-03-01", date: "2026-03-01", plan: slots([["Study", "plan-read"]]), planNote: "wake early", real: slots([["Productive", "alpha"], ["Productive", "beta"], ["Productive", "gamma"]]), realNote: "zz" },
      { id: "2026-03-02", date: "2026-03-02", plan: emptySlots(), planNote: "", real: slots([["Productive", "delta"], ["Rest", "nap"]]), realNote: "aa" },
      { id: "2026-03-03", date: "2026-03-03", plan: emptySlots(), planNote: "", real: emptySlots(), realNote: "" },
    ]);

  it("finds days by weekday name, activity text, planning note and reflection", async () => {
    seedDays();
    await renderPage(<DailyPage />);
    search("monday");
    expect(firstCells()).toEqual([expect.stringContaining("02 Mar 2026")]);
    search("plan-read");
    expect(firstCells()).toEqual([expect.stringContaining("01 Mar 2026")]);
    search("wake early");
    expect(firstCells()).toEqual([expect.stringContaining("01 Mar 2026")]);
    search("zz");
    expect(firstCells()).toEqual([expect.stringContaining("01 Mar 2026")]);
    search("productive study"); // both words live on the 1st (plan Study + real Productive)
    expect(firstCells()).toEqual([expect.stringContaining("01 Mar 2026")]);
    search("productive");
    expect(rows()).toHaveLength(2);
  });

  it("sorts by productive slot count, by activity text (blank last) and by reflection", async () => {
    seedDays();
    const { user } = await renderPage(<DailyPage />);
    await sortBy(user, /^Productive slots/);
    expect(firstCells().map((c) => c!.slice(0, 6))).toEqual(["03 Mar", "02 Mar", "01 Mar"]); // 0, 1, 3 productive
    await sortBy(user, /^Reality/);
    expect(firstCells().map((c) => c!.slice(0, 6))).toEqual(["01 Mar", "02 Mar", "03 Mar"]); // "alpha…", "delta nap", ""
    await sortBy(user, /^Reflection/);
    expect(firstCells().map((c) => c!.slice(0, 6))).toEqual(["02 Mar", "01 Mar", "03 Mar"]); // "aa", "zz", ""
  });
});

describe("MonthlyPage columns and search", () => {
  const seedMonths = () =>
    seed("monthly", [
      { id: "2026-01", month: "2026-01", targets: [{ text: "Read two books", done: true }, { text: "Run", done: false }], summary: "bbb" },
      { id: "2026-02", month: "2026-02", targets: [], summary: "" },
      { id: "2026-03", month: "2026-03", targets: [{ text: "Save", done: true }], summary: "aaa" },
    ]);

  it("finds months by name, target text and summary", async () => {
    seedMonths();
    await renderPage(<MonthlyPage />);
    search("march 2026");
    expect(firstCells()).toEqual(["March 2026"]);
    search("read two");
    expect(firstCells()).toEqual(["January 2026"]);
    search("bbb");
    expect(firstCells()).toEqual(["January 2026"]);
  });

  it("sorts by completion ratio (months without targets first when ascending) and by summary", async () => {
    seedMonths();
    const { user } = await renderPage(<MonthlyPage />);
    await sortBy(user, /^Targets/);
    expect(firstCells()).toEqual(["February 2026", "January 2026", "March 2026"]); // none, 50%, 100%
    await sortBy(user, /^Summary/);
    expect(firstCells()).toEqual(["March 2026", "January 2026", "February 2026"]); // aaa, bbb, blank last
    await sortBy(user, /^Month/);
    expect(firstCells()).toEqual(["January 2026", "February 2026", "March 2026"]);
  });
});

describe("BookPage columns and search", () => {
  const book = (id: string, over: Record<string, unknown>) => ({ id, title: id, author: "", source: "Buy", pages: null, status: "Reading", rating: 0, genre: "", startDate: "", endDate: "", essence: "", ...over });
  const seedBooks = () =>
    seed("book", [
      book("Bravo", { author: "Zed Author", pages: 300, rating: 5, genre: "Novel", source: "Borrow", startDate: "2026-02-01", status: "Finished", endDate: "2026-03-01" }),
      book("Alpha", { author: "Amy Author", pages: 100, rating: 3, genre: "History", source: "Free", startDate: "2026-01-01" }),
      book("Charlie", { pages: null, rating: 0, startDate: "" }),
    ]);

  it("finds books by author, genre and source", async () => {
    seedBooks();
    await renderPage(<BookPage />);
    search("zed");
    expect(firstCells()).toEqual(["Bravo"]);
    search("history");
    expect(firstCells()).toEqual(["Alpha"]);
    search("borrow");
    expect(firstCells()).toEqual(["Bravo"]);
  });

  // Stored order is Bravo, Alpha, Charlie; equal values keep that order, and blank values always go last.
  it.each([
    ["Title", /^Title/, ["Alpha", "Bravo", "Charlie"]],
    ["Author (Amy, Zed, blank)", /^Author/, ["Alpha", "Bravo", "Charlie"]],
    ["Pages (100, 300, unknown)", /^Pages/, ["Alpha", "Bravo", "Charlie"]],
    ["Rating (3, 5, unrated 0 first)", /^Rating/, ["Charlie", "Alpha", "Bravo"]],
    ["Genre (History, Novel, blank)", /^Genre/, ["Alpha", "Bravo", "Charlie"]],
    ["Source (Borrow, Buy, Free)", /^Source/, ["Bravo", "Charlie", "Alpha"]],
    ["Started (Jan, Feb, blank)", /^Started/, ["Alpha", "Bravo", "Charlie"]],
    ["Finished (Mar, blanks keep order)", /^Finished/, ["Bravo", "Alpha", "Charlie"]],
  ])("sorting by %s ascending", async (_label, column, expected) => {
    seedBooks();
    const { user } = await renderPage(<BookPage />);
    await sortBy(user, column);
    expect(firstCells()).toEqual(expected);
  });
});

describe("WishlistPage columns, search and filters", () => {
  const wish = (id: string, over: Record<string, unknown>) => ({ id, item: id, category: "", date: "2026-03-01", price: null, bought: false, realDate: "", realPrice: null, note: "", ...over });
  const seedWishes = () =>
    // Stored order is Charlie, Bravo, Alpha; equal values keep that order, and blank values always go last.
    seed("wishlist", [
      wish("Charlie", { category: "Tools", price: null, date: "2026-04-01" }),
      wish("Bravo", { category: "Tools", price: 300, note: "birthday gift" }),
      wish("Alpha", { category: "Gadget", price: 100, bought: true, realDate: "2026-03-09", realPrice: 90, date: "2026-02-01" }),
    ]);

  it("finds wishes by note, category and bought/pending state", async () => {
    seedWishes();
    await renderPage(<WishlistPage />);
    search("birthday");
    expect(firstCells()).toEqual(["Bravo"]);
    search("gadget");
    expect(firstCells()).toEqual(["Alpha"]);
    search("bought");
    expect(firstCells()).toEqual(["Alpha"]);
    search("pending tools");
    expect(firstCells().sort()).toEqual(["Bravo", "Charlie"]);
  });

  it.each([
    ["Item", /^Item/, ["Alpha", "Bravo", "Charlie"]],
    ["Category (Gadget, Tools, Tools)", /^Category/, ["Alpha", "Charlie", "Bravo"]],
    ["Status (Bought, Pending, Pending)", /^Status/, ["Alpha", "Charlie", "Bravo"]],
    ["Price (100, 300, unpriced last)", /^Price/, ["Alpha", "Bravo", "Charlie"]],
    ["Added (Feb, Mar, Apr)", /^Added/, ["Alpha", "Bravo", "Charlie"]],
    ["Bought on (only Alpha has a date)", /^Bought on/, ["Alpha", "Charlie", "Bravo"]],
    ["Paid (only Alpha has a price paid)", /^Paid/, ["Alpha", "Charlie", "Bravo"]],
  ])("sorting by %s ascending", async (_label, column, expected) => {
    seedWishes();
    const { user } = await renderPage(<WishlistPage />);
    await sortBy(user, column);
    expect(firstCells()).toEqual(expected);
  });

  it("filters by status and category", async () => {
    seedWishes();
    const { user } = await renderPage(<WishlistPage />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "Pending");
    expect(rows()).toHaveLength(2);
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "Tools");
    expect(rows()).toHaveLength(2);
    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "Bought");
    expect(screen.getByText("No items match your search or filters.")).toBeInTheDocument();
  });
});

describe("FinancePage filters and note sort", () => {
  const tx = (id: string, over: Record<string, unknown>) => ({ id, date: "2026-03-05", type: "outcome", amount: 100, platform: "Cash", category: "Food", note: id, ...over });
  const seedTx = () =>
    seed("finance", [
      tx("b-note", { date: "2026-03-05" }),
      tx("a-note", { date: "2026-02-10", type: "income", platform: "Mandiri", category: "Pemasukan" }),
      tx("c-note", { date: "2026-02-11", platform: "Gopay" }),
    ]);

  it("offers months newest first and filters by month, type, category and platform", async () => {
    seedTx();
    const { user } = await renderPage(<FinancePage />);
    const month = screen.getByRole("combobox", { name: "Month" });
    expect(within(month).getAllByRole("option").map((o) => o.textContent)).toEqual(["Month: all", "2026-03", "2026-02"]);
    await user.selectOptions(month, "2026-02");
    expect(rows()).toHaveLength(2);
    await user.selectOptions(screen.getByRole("combobox", { name: "Type" }), "income");
    expect(rows()).toHaveLength(1);
    await user.selectOptions(screen.getByRole("combobox", { name: "Type" }), "");
    await user.selectOptions(screen.getByRole("combobox", { name: "Platform" }), "Gopay");
    expect(rows()).toHaveLength(1);
    await user.selectOptions(screen.getByRole("combobox", { name: "Platform" }), "");
    await user.selectOptions(screen.getByRole("combobox", { name: "Category" }), "Pemasukan");
    expect(rows()).toHaveLength(1);
  });

  it("sorts by note, category, platform and type", async () => {
    seedTx();
    const { user } = await renderPage(<FinancePage />);
    await sortBy(user, /^Note/);
    expect(rows().map((r) => within(r).getAllByRole("cell")[4].textContent!.trim().split(" ")[0])).toEqual(["a-note", "b-note", "c-note"]);
    await sortBy(user, /^Platform/);
    expect(rows().map((r) => within(r).getAllByRole("cell")[3].textContent)).toEqual(["Cash", "Gopay", "Mandiri"]);
    await sortBy(user, /^Category/);
    expect(rows().map((r) => within(r).getAllByRole("cell")[2].textContent)).toEqual(["Food", "Food", "Pemasukan"]);
    await sortBy(user, /^Type/);
    expect(rows().map((r) => within(r).getAllByRole("cell")[1].textContent)).toEqual(["Income", "Outcome", "Outcome"]);
  });
});

describe("TaskPage search", () => {
  const task = (id: string, over: Record<string, unknown>) => ({ id, title: id, due: "", status: "todo", priority: "low", note: "", ...over });
  it("finds tasks by note, status, priority and due date text", async () => {
    seed("task", [task("one", { note: "call the bank" }), task("two", { status: "doing", priority: "high" }), task("three", { due: "2031-05-06" })]);
    await renderPage(<TaskPage />);
    search("bank");
    expect(firstCells()).toEqual(["one"]);
    search("doing high");
    expect(firstCells()).toEqual(["two"]);
    search("2031-05");
    expect(firstCells()).toEqual(["three"]);
  });

  it("sorts by title, status and note", async () => {
    seed("task", [task("b", { note: "z", status: "done" }), task("a", { note: "y", status: "todo" }), task("c", { note: "", status: "doing" })]);
    const { user } = await renderPage(<TaskPage />);
    await sortBy(user, /^Task/);
    expect(firstCells()).toEqual(["a", "b", "c"]);
    await sortBy(user, /^Status/);
    expect(firstCells()).toEqual(["c", "b", "a"]); // alphabetical: doing, done, todo
    await sortBy(user, /^Note/);
    expect(firstCells()).toEqual(["a", "b", "c"]); // y, z, blank last
  });
});
