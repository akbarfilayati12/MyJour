/**
 * End-to-end behaviour of the list/form pages, driven through the real providers and localStorage.
 * Covers EntityPage (add, edit, delete, validation, duplicate guard, failures) and each page's own columns/actions.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptySlots } from "../lib/schema";
import { renderPage, seed, stored } from "../test/render";
import { BookPage } from "./BookPage";
import { DailyPage } from "./DailyPage";
import { FinancePage } from "./FinancePage";
import { MonthlyPage } from "./MonthlyPage";
import { TaskPage } from "./TaskPage";
import { WishlistPage } from "./WishlistPage";

afterEach(() => vi.restoreAllMocks());

const tableRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const dialog = () => screen.getByRole("dialog");
const tx = (over: Record<string, unknown> = {}) => ({ id: "t1", date: "2026-03-05", type: "outcome", amount: 25000, platform: "Gopay", category: "Transportasi", note: "gojek", ...over });

describe("EntityPage via FinancePage", () => {
  it("starts empty with a friendly message and a zero footer-free list", async () => {
    await renderPage(<FinancePage />);
    expect(screen.getByText("No transaction entries yet. Add your first one.")).toBeInTheDocument();
    expect(screen.getByText("0 items")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("validates before saving and shows field errors without storing anything", async () => {
    const { user } = await renderPage(<FinancePage />);
    await user.click(screen.getByRole("button", { name: "+ Add transaction" }));
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(within(dialog()).getByText("Enter an amount")).toBeInTheDocument();
    expect(within(dialog()).getByText("Enter a category")).toBeInTheDocument();
    expect(stored("finance")).toHaveLength(0);
    expect(dialog()).toBeInTheDocument();
  });

  it("rejects a blank date typed into the form", async () => {
    const { user } = await renderPage(<FinancePage />);
    await user.click(screen.getByRole("button", { name: "+ Add transaction" }));
    await user.type(within(dialog()).getByLabelText(/Amount/), "100");
    await user.type(within(dialog()).getByLabelText(/Category/), "Kebutuhan");
    fireEvent.change(within(dialog()).getByLabelText(/^Date/), { target: { value: "" } });
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(within(dialog()).getByText("Pick a valid date")).toBeInTheDocument();
    expect(stored("finance")).toHaveLength(0);
  });

  it("adds a transaction, closes the form and shows it with the footer totals", async () => {
    const { user } = await renderPage(<FinancePage />);
    await user.click(screen.getByRole("button", { name: "+ Add transaction" }));
    expect(dialog()).toHaveAccessibleName("Add transaction");
    fireEvent.change(within(dialog()).getByLabelText(/^Date/), { target: { value: "2026-03-05" } });
    await user.type(within(dialog()).getByLabelText(/Amount/), "25000");
    await user.type(within(dialog()).getByLabelText(/Category/), "Transportasi");
    await user.type(within(dialog()).getByLabelText(/Platform/), "Gopay");
    await user.type(within(dialog()).getByLabelText(/Note/), "gojek");
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored("finance")).toEqual([expect.objectContaining({ date: "2026-03-05", type: "outcome", amount: 25000, category: "Transportasi", platform: "Gopay", note: "gojek" })]);
    const row = tableRows()[0];
    expect(within(row).getByText("05 Mar 2026")).toBeInTheDocument();
    expect(within(row).getByText("Outcome")).toBeInTheDocument();
    expect(within(row).getByText(/25\.000/)).toBeInTheDocument();
    expect(screen.getByText(/across 1 shown entries/)).toBeInTheDocument();
  });

  it("offers earlier categories as suggestions in the next form", async () => {
    seed("finance", [tx({ category: "Zakat" })]);
    const { user } = await renderPage(<FinancePage />);
    await user.click(screen.getByRole("button", { name: "+ Add transaction" }));
    const list = within(dialog()).getByLabelText(/Category/).getAttribute("list")!;
    const options = [...document.querySelectorAll(`#${CSS.escape(list)} option`)].map((o) => o.getAttribute("value"));
    expect(options).toContain("Zakat");
    expect(options).toContain("Kebutuhan"); // built-in preset
  });

  it("edits an existing record, keeping its id and creation time", async () => {
    seed("finance", [tx({ createdAt: 111 })]);
    const { user } = await renderPage(<FinancePage />);
    await user.click(within(tableRows()[0]).getByRole("button", { name: "Edit" }));
    expect(dialog()).toHaveAccessibleName("Edit transaction");
    expect(within(dialog()).getByLabelText(/Amount/)).toHaveValue(25000);
    const amount = within(dialog()).getByLabelText(/Amount/);
    await user.clear(amount);
    await user.type(amount, "30000");
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored("finance")).toEqual([expect.objectContaining({ id: "t1", amount: 30000, createdAt: 111 })]);
    expect(stored("finance")[0].updatedAt).toBeGreaterThan(111);
  });

  it("Cancel and Escape close the form without saving", async () => {
    const { user } = await renderPage(<FinancePage />);
    await user.click(screen.getByRole("button", { name: "+ Add transaction" }));
    await user.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "+ Add transaction" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(stored("finance")).toHaveLength(0);
  });

  it("deletes only after confirmation", async () => {
    seed("finance", [tx()]);
    const { user } = await renderPage(<FinancePage />);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    await user.click(within(tableRows()[0]).getByRole("button", { name: "Delete" }));
    expect(confirm).toHaveBeenCalledWith("Delete this transaction? This cannot be undone.");
    expect(stored("finance")).toHaveLength(1);
    await user.click(within(tableRows()[0]).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(stored("finance")).toHaveLength(0));
    expect(screen.getByText("No transaction entries yet. Add your first one.")).toBeInTheDocument();
  });

  it("reports a failed delete instead of failing silently", async () => {
    seed("finance", [tx()]);
    const { user } = await renderPage(<FinancePage />);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage full");
    });
    await user.click(within(tableRows()[0]).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(alert).toHaveBeenCalledWith("Could not delete: storage full"));
  });

  it("shows the storage error in the form when saving fails, and stays open", async () => {
    const { user } = await renderPage(<FinancePage />);
    await user.click(screen.getByRole("button", { name: "+ Add transaction" }));
    await user.type(within(dialog()).getByLabelText(/Amount/), "100");
    await user.type(within(dialog()).getByLabelText(/Category/), "X");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage full");
    });
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(await within(dialog()).findByText("storage full")).toBeInTheDocument();
    expect(within(dialog()).getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("flags possible duplicates but never merges or hides them", async () => {
    seed("finance", [tx({ id: "a" }), tx({ id: "b" }), tx({ id: "c", note: "different" })]);
    await renderPage(<FinancePage />);
    expect(tableRows()).toHaveLength(3);
    expect(within(screen.getByRole("table")).getAllByText("Possible duplicate")).toHaveLength(2);
  });

  it("searches across date text, type, category, platform, note and amount", async () => {
    seed("finance", [tx({ id: "a" }), tx({ id: "b", note: "lunch", category: "Kebutuhan", amount: 50000, platform: "Cash", type: "income" })]);
    const { user } = await renderPage(<FinancePage />);
    const search = screen.getByRole("searchbox", { name: "Search" });
    await user.type(search, "income cash");
    expect(tableRows()).toHaveLength(1);
    await user.clear(search);
    await user.type(search, "05 mar");
    expect(tableRows()).toHaveLength(2);
    await user.clear(search);
    await user.type(search, "25000");
    expect(tableRows()).toHaveLength(1);
  });

  it("sorts newest first by default, and the amount column sorts numerically", async () => {
    seed("finance", [tx({ id: "a", date: "2026-01-01", amount: 900 }), tx({ id: "b", date: "2026-03-01", amount: 10000 }), tx({ id: "c", date: "2026-02-01", amount: 500 })]);
    const { user } = await renderPage(<FinancePage />);
    const dates = () => tableRows().map((r) => within(r).getAllByRole("cell")[0].textContent);
    expect(dates()).toEqual(["01 Mar 2026", "01 Feb 2026", "01 Jan 2026"]);
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: /Amount/ }));
    expect(tableRows().map((r) => within(r).getAllByRole("cell")[5].textContent)).toEqual([expect.stringContaining("500"), expect.stringContaining("900"), expect.stringContaining("10.000")]);
  });

  it("totals income, outcome and saving in the footer for the filtered rows", async () => {
    seed("finance", [tx({ id: "a", type: "income", amount: 1000 }), tx({ id: "b", type: "outcome", amount: 300 }), tx({ id: "c", type: "saving", amount: 200 })]);
    await renderPage(<FinancePage />);
    const footer = screen.getByText(/across 3 shown entries/).parentElement!;
    expect(footer).toHaveTextContent(/Income:\s*Rp\s?1\.000/);
    expect(footer).toHaveTextContent(/Outcome:\s*Rp\s?300/);
    expect(footer).toHaveTextContent(/Saving:\s*Rp\s?200/);
  });
});

describe("DailyPage", () => {
  const day = (date: string, over: Record<string, unknown> = {}) => ({
    id: date, date, plan: emptySlots(), planNote: "", realNote: "", real: emptySlots(), ...over,
  });
  const real = (pillars: string[]) => emptySlots().map((s, i) => ({ ...s, pillar: pillars[i] ?? "", activity: pillars[i] ? `act${i}` : "" }));

  it("summarises productive slots and truncates long text", async () => {
    seed("daily", [
      day("2026-03-01", { real: real(["Productive", "Productive", "Rest"]) }),
      day("2026-03-02"),
      day("2026-03-03", { real: real(["Rest"]), realNote: "x".repeat(120) }),
    ]);
    await renderPage(<DailyPage />);
    const rows = tableRows();
    expect(within(rows[2]).getByText("2/3")).toBeInTheDocument(); // oldest row last (default newest first)
    expect(within(rows[0]).getByText("0/1")).toBeInTheDocument();
    expect(within(rows[1]).queryByText(/\d\/\d/)).toBeNull(); // 03-02 has no entries: dash
    expect(within(rows[0]).getByText(/x{90}…/)).toBeInTheDocument();
    expect(within(rows[2]).getByText(/Sunday/)).toBeInTheDocument();
  });

  it("creates an entry using the date as its id and fills time slots", async () => {
    const { user } = await renderPage(<DailyPage />);
    await user.click(screen.getByRole("button", { name: "+ Add daily entry" }));
    fireEvent.change(within(dialog()).getByLabelText(/^Date/), { target: { value: "2026-03-05" } });
    const realActivity = within(dialog()).getAllByLabelText(/^Reality .* activity$/)[0];
    await user.type(realActivity, "wrote tests");
    await user.selectOptions(within(dialog()).getAllByLabelText(/^Reality .* pillar$/)[0], "Productive");
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored("daily")).toEqual([expect.objectContaining({ id: "2026-03-05", date: "2026-03-05" })]);
    expect((stored("daily")[0].real as { pillar: string; activity: string }[])[0]).toEqual({ pillar: "Productive", activity: "wrote tests" });
  });

  it("refuses a second entry for the same date and says why", async () => {
    seed("daily", [day("2026-03-05")]);
    const { user } = await renderPage(<DailyPage />);
    await user.click(screen.getByRole("button", { name: "+ Add daily entry" }));
    fireEvent.change(within(dialog()).getByLabelText(/^Date/), { target: { value: "2026-03-05" } });
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(within(dialog()).getByText("A daily entry for this date already exists. Edit it instead.")).toBeInTheDocument();
    expect(stored("daily")).toHaveLength(1);
  });

  it("locks the date when editing so the id cannot drift", async () => {
    seed("daily", [day("2026-03-05")]);
    const { user } = await renderPage(<DailyPage />);
    await user.click(within(tableRows()[0]).getByRole("button", { name: "Edit" }));
    expect(within(dialog()).getByLabelText(/^Date/)).toBeDisabled();
    await user.type(within(dialog()).getByLabelText("Reflection"), "good day");
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored("daily")).toEqual([expect.objectContaining({ id: "2026-03-05", realNote: "good day" })]);
  });
});

describe("MonthlyPage", () => {
  const month = (m: string, over: Record<string, unknown> = {}) => ({ id: m, month: m, targets: [], summary: "", ...over });

  it("shows target progress, an empty-targets note and truncated summaries", async () => {
    seed("monthly", [
      month("2026-01", { targets: [{ text: "a", done: true }, { text: "b", done: false }] }),
      month("2026-02"),
      month("2026-03", { targets: [{ text: "  ", done: true }], summary: "y".repeat(150) }),
    ]);
    await renderPage(<MonthlyPage />);
    const rows = tableRows();
    expect(within(rows[2]).getByText("1/2 done")).toBeInTheDocument();
    expect(within(rows[2]).getByText("January 2026")).toBeInTheDocument();
    expect(within(rows[1]).getByText("No targets")).toBeInTheDocument();
    expect(within(rows[0]).getByText("No targets")).toBeInTheDocument(); // blank target text is ignored
    expect(within(rows[0]).getByText(/y{120}…/)).toBeInTheDocument();
  });

  it("adds a review with a target and prevents a second review for the same month", async () => {
    const { user } = await renderPage(<MonthlyPage />);
    await user.click(screen.getByRole("button", { name: "+ Add monthly review" }));
    fireEvent.change(within(dialog()).getByLabelText(/^Month/), { target: { value: "2026-05" } });
    await user.type(within(dialog()).getByRole("textbox", { name: "Target 1" }), "Read 2 books");
    await user.click(within(dialog()).getByRole("button", { name: "+ Add target" }));
    await user.type(within(dialog()).getByRole("textbox", { name: "Target 2" }), "Run");
    await user.click(within(dialog()).getByRole("checkbox", { name: "Target 2 done" }));
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored("monthly")).toEqual([expect.objectContaining({ id: "2026-05", targets: [{ text: "Read 2 books", done: false }, { text: "Run", done: true }] })]);

    await user.click(screen.getByRole("button", { name: "+ Add monthly review" }));
    fireEvent.change(within(dialog()).getByLabelText(/^Month/), { target: { value: "2026-05" } });
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(within(dialog()).getByText("A monthly review for this month already exists. Edit it instead.")).toBeInTheDocument();
  });

  it("removes a target from the form", async () => {
    const { user } = await renderPage(<MonthlyPage />);
    await user.click(screen.getByRole("button", { name: "+ Add monthly review" }));
    await user.click(within(dialog()).getByRole("button", { name: "Remove target 1" }));
    expect(within(dialog()).queryByRole("textbox", { name: "Target 1" })).toBeNull();
  });
});

describe("BookPage", () => {
  const book = (over: Record<string, unknown> = {}) => ({
    id: "b1", title: "Atomic Habits", author: "James Clear", source: "Buy", pages: 320, status: "Reading", rating: 0, genre: "Self Development", startDate: "2026-02-01", endDate: "", essence: "", ...over,
  });

  it("renders stars, status badges and dashes for missing values", async () => {
    seed("book", [book({ status: "Finished", rating: 4, endDate: "2026-03-01" }), book({ id: "b2", title: "No Data", pages: null, author: "" })]);
    await renderPage(<BookPage />);
    const table = within(screen.getByRole("table"));
    expect(table.getByLabelText("4 of 5")).toHaveTextContent("★★★★☆");
    // "Finished" is also a column title, so look for the status badge specifically.
    expect(table.getByText("Finished", { selector: ".badge" })).toBeInTheDocument();
    expect(table.getByText("Reading", { selector: ".badge" })).toBeInTheDocument();
    expect(table.getByLabelText("0 of 5")).toHaveTextContent("–");
  });

  it("requires a title and adds a book with a star rating", async () => {
    const { user } = await renderPage(<BookPage />);
    await user.click(screen.getByRole("button", { name: "+ Add book" }));
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(within(dialog()).getByText("Enter the title")).toBeInTheDocument();
    await user.type(within(dialog()).getByLabelText(/^Title/), "Deep Work");
    await user.type(within(dialog()).getByLabelText(/Total pages/), "300");
    await user.click(within(dialog()).getByRole("radio", { name: "5 stars" }));
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored("book")).toEqual([expect.objectContaining({ title: "Deep Work", pages: 300, rating: 5, status: "Reading" })]);
  });

  it("rejects an end date before the start date", async () => {
    const { user } = await renderPage(<BookPage />);
    await user.click(screen.getByRole("button", { name: "+ Add book" }));
    await user.type(within(dialog()).getByLabelText(/^Title/), "T");
    fireEvent.change(within(dialog()).getByLabelText(/Start date/), { target: { value: "2026-03-10" } });
    fireEvent.change(within(dialog()).getByLabelText(/End date/), { target: { value: "2026-03-01" } });
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(within(dialog()).getByText("End date is before the start date")).toBeInTheDocument();
    expect(stored("book")).toHaveLength(0);
  });

  it("'Mark finished' appears only for books being read and stamps the end date", async () => {
    seed("book", [book(), book({ id: "b2", title: "Done", status: "Finished", endDate: "2026-02-20" })]);
    const { user } = await renderPage(<BookPage />);
    expect(within(screen.getByRole("table")).getAllByRole("button", { name: "Mark finished" })).toHaveLength(1);
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: "Mark finished" }));
    await waitFor(() => expect(stored("book").every((b) => b.status === "Finished")).toBe(true));
    const updated = stored("book").find((b) => b.id === "b1")!;
    expect(updated.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(stored("book").find((b) => b.id === "b2")!.endDate).toBe("2026-02-20"); // untouched
  });

  it("keeps an existing end date when marking finished", async () => {
    seed("book", [book({ endDate: "2026-03-09" })]);
    const { user } = await renderPage(<BookPage />);
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: "Mark finished" }));
    await waitFor(() => expect(stored("book")[0].status).toBe("Finished"));
    expect(stored("book")[0].endDate).toBe("2026-03-09");
  });

  it("filters by status and finds books by essence text", async () => {
    seed("book", [book({ essence: "tiny gains" }), book({ id: "b2", title: "Other", status: "Finished", endDate: "2026-03-01" })]);
    const { user } = await renderPage(<BookPage />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "Finished");
    expect(tableRows()).toHaveLength(1);
    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "");
    await user.type(screen.getByRole("searchbox", { name: "Search" }), "tiny gains");
    expect(tableRows()).toHaveLength(1);
    expect(within(tableRows()[0]).getByText("Atomic Habits")).toBeInTheDocument();
  });
});

describe("WishlistPage", () => {
  const wish = (over: Record<string, unknown> = {}) => ({
    id: "w1", item: "Keyboard", category: "Tools", date: "2026-03-01", price: 500000, bought: false, realDate: "", realPrice: null, note: "", ...over,
  });

  it("shows pending/bought status, prices with dashes, and the pending footer", async () => {
    seed("wishlist", [wish(), wish({ id: "w2", item: "Book", price: null }), wish({ id: "w3", item: "Mouse", bought: true, realDate: "2026-03-05", realPrice: 90000, price: 100000 })]);
    await renderPage(<WishlistPage />);
    const table = within(screen.getByRole("table"));
    expect(table.getAllByText("Pending")).toHaveLength(2);
    expect(table.getByText("Bought")).toBeInTheDocument();
    expect(table.getAllByText("–").length).toBeGreaterThan(0);
    expect(screen.getByText(/Pending:/).parentElement).toHaveTextContent(/Pending: 2 items · Rp\s?500\.000/);
  });

  it("reveals purchase fields only when 'Already bought' is ticked", async () => {
    const { user } = await renderPage(<WishlistPage />);
    await user.click(screen.getByRole("button", { name: "+ Add wish" }));
    expect(within(dialog()).queryByLabelText(/Bought on/)).toBeNull();
    expect(within(dialog()).queryByLabelText(/Price paid/)).toBeNull();
    await user.click(within(dialog()).getByLabelText("Already bought"));
    expect(within(dialog()).getByLabelText(/Bought on/)).toBeInTheDocument();
    expect(within(dialog()).getByLabelText(/Price paid/)).toBeInTheDocument();
  });

  it("saves a bought wish and rejects a purchase date before the wish date", async () => {
    const { user } = await renderPage(<WishlistPage />);
    await user.click(screen.getByRole("button", { name: "+ Add wish" }));
    await user.type(within(dialog()).getByLabelText(/^Item/), "Headphones");
    fireEvent.change(within(dialog()).getByLabelText(/Date added/), { target: { value: "2026-03-10" } });
    await user.click(within(dialog()).getByLabelText("Already bought"));
    fireEvent.change(within(dialog()).getByLabelText(/Bought on/), { target: { value: "2026-03-01" } });
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(within(dialog()).getByText("Purchase date is before the wishlist date")).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText(/Bought on/), { target: { value: "2026-03-12" } });
    await user.type(within(dialog()).getByLabelText(/Price paid/), "250000");
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored("wishlist")).toEqual([expect.objectContaining({ item: "Headphones", bought: true, realDate: "2026-03-12", realPrice: 250000, price: null })]);
  });

  it("'Mark bought' only on pending items; copies the expected price as the paid price", async () => {
    seed("wishlist", [wish(), wish({ id: "w2", item: "Done", bought: true, realDate: "2026-03-05" })]);
    const { user } = await renderPage(<WishlistPage />);
    expect(within(screen.getByRole("table")).getAllByRole("button", { name: "Mark bought" })).toHaveLength(1);
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: "Mark bought" }));
    await waitFor(() => expect(stored("wishlist").find((w) => w.id === "w1")!.bought).toBe(true));
    const w = stored("wishlist").find((x) => x.id === "w1")!;
    expect(w.realPrice).toBe(500000);
    expect(w.realDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("keeps a wish whose purchase date was text in the old file (blank date) without crashing", async () => {
    seed("wishlist", [wish({ bought: true, realDate: "", note: "Pinjam" })]);
    await renderPage(<WishlistPage />);
    expect(tableRows()).toHaveLength(1);
    expect(within(tableRows()[0]).getAllByText("–").length).toBeGreaterThan(0);
  });
});

describe("TaskPage", () => {
  const task = (over: Record<string, unknown> = {}) => ({ id: "k1", title: "Write report", due: "2000-01-01", status: "todo", priority: "high", note: "", ...over });

  it("marks overdue open tasks and not finished or undated ones", async () => {
    seed("task", [task(), task({ id: "k2", title: "Finished old", status: "done" }), task({ id: "k3", title: "No date", due: "" })]);
    await renderPage(<TaskPage />);
    const table = within(screen.getByRole("table"));
    expect(table.getAllByText(/overdue/)).toHaveLength(1);
    expect(within(tableRows().find((r) => within(r).queryByText("Write report"))!).getByText(/01 Jan 2000 · overdue/)).toBeInTheDocument();
  });

  it("sorts by due date with undated tasks last, and by priority rank", async () => {
    seed("task", [task({ id: "a", title: "A", due: "2030-02-01", priority: "low" }), task({ id: "b", title: "B", due: "", priority: "high" }), task({ id: "c", title: "C", due: "2030-01-01", priority: "medium" })]);
    const { user } = await renderPage(<TaskPage />);
    const titles = () => tableRows().map((r) => within(r).getAllByRole("cell")[0].textContent);
    expect(titles()).toEqual(["C", "A", "B"]);
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: /Priority/ }));
    expect(titles()).toEqual(["A", "C", "B"]); // low, medium, high
  });

  it("toggles done and reopen from the row button", async () => {
    seed("task", [task({ due: "" })]);
    const { user } = await renderPage(<TaskPage />);
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: "Mark done" }));
    await waitFor(() => expect(stored("task")[0].status).toBe("done"));
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: "Reopen" }));
    await waitFor(() => expect(stored("task")[0].status).toBe("todo"));
  });

  it("adds a task with defaults (todo, medium) and requires a title", async () => {
    const { user } = await renderPage(<TaskPage />);
    await user.click(screen.getByRole("button", { name: "+ Add task" }));
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(within(dialog()).getByText("Enter the task")).toBeInTheDocument();
    await user.type(within(dialog()).getByLabelText(/^Task/), "Buy milk");
    await user.click(within(dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored("task")).toEqual([expect.objectContaining({ title: "Buy milk", status: "todo", priority: "medium", due: "" })]);
  });

  it("filters by status and priority together", async () => {
    seed("task", [task({ id: "a", title: "A", status: "doing" }), task({ id: "b", title: "B", status: "doing", priority: "low" }), task({ id: "c", title: "C" })]);
    const { user } = await renderPage(<TaskPage />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "doing");
    await user.selectOptions(screen.getByRole("combobox", { name: "Priority" }), "high");
    expect(tableRows()).toHaveLength(1);
    expect(within(tableRows()[0]).getByText("A")).toBeInTheDocument();
  });
});
