import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { addDays, monthKey, today } from "../lib/format";
import { PRAYERS, emptySlots } from "../lib/schema";
import { renderPage, seed } from "../test/render";
import { DashboardPage } from "./DashboardPage";

const region = (name: string) => screen.getByRole("region", { name });
const t = today();
const slots = (pillars: string[]) => emptySlots().map((s, i) => (pillars[i] ? { pillar: pillars[i], activity: `a${i}` } : s));

function seedEverything() {
  seed("finance", [
    { id: "f1", date: t, type: "income", amount: 1_000_000, platform: "Mandiri", category: "Pemasukan", note: "" },
    { id: "f2", date: t, type: "outcome", amount: 250_000, platform: "Cash", category: "Makan", note: "" },
    { id: "f3", date: t, type: "outcome", amount: 50_000, platform: "Gopay", category: "Transport", note: "" },
    { id: "f4", date: t, type: "saving", amount: 100_000, platform: "BCA", category: "Tabungan", note: "" },
  ]);
  seed("ibadah", PRAYERS.map((h) => ({ id: `${t}_${h}`, date: t, habit: h, done: true })));
  seed("daily", [{ id: t, date: t, plan: emptySlots(), planNote: "", real: slots(["Productive", "Productive", "Productive", "Rest"]), realNote: "" }]);
  seed("book", [
    { id: "b1", title: "Done Book", author: "", source: "Buy", pages: 300, status: "Finished", rating: 4, genre: "", startDate: addDays(t, -5), endDate: t, essence: "" },
    { id: "b2", title: "Reading Now", author: "", source: "Buy", pages: 100, status: "Reading", rating: 0, genre: "", startDate: addDays(t, -1), endDate: "", essence: "" },
  ]);
  seed("wishlist", [
    { id: "w1", item: "Keyboard", category: "", date: t, price: 500_000, bought: false, realDate: "", realPrice: null, note: "" },
    { id: "w2", item: "Unpriced", category: "", date: t, price: null, bought: false, realDate: "", realPrice: null, note: "" },
    { id: "w3", item: "Mouse", category: "", date: t, price: 100_000, bought: true, realDate: t, realPrice: 90_000, note: "" },
  ]);
  seed("task", [
    { id: "k1", title: "Old task", due: "2000-01-01", status: "todo", priority: "high", note: "" },
    { id: "k2", title: "Upcoming task", due: addDays(t, 3), status: "doing", priority: "low", note: "" },
    { id: "k3", title: "Finished task", due: "", status: "done", priority: "low", note: "" },
  ]);
  seed("monthly", [{ id: monthKey(t), month: monthKey(t), targets: [{ text: "Read", done: true }, { text: "Run", done: false }], summary: "" }]);
}

describe("empty dashboard", () => {
  it("welcomes a new user with links to the first things to add", async () => {
    await renderPage(<DashboardPage />);
    expect(screen.getByText("Welcome! Nothing is recorded yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "a transaction" })).toHaveAttribute("href", "/finance");
    expect(screen.getByRole("link", { name: "today's ibadah" })).toHaveAttribute("href", "/ibadah");
    expect(screen.getByRole("link", { name: "a daily entry" })).toHaveAttribute("href", "/daily");
  });

  it("shows zeros and 'nothing here' messages instead of NaN or crashes", async () => {
    await renderPage(<DashboardPage />);
    for (const label of ["Income", "Outcome", "Saved"]) {
      expect(screen.getByText(label).nextElementSibling).toHaveTextContent(/^Rp\s?0$/);
    }
    expect(screen.getByText("Net (income − outcome)").nextElementSibling).toHaveTextContent(/^Rp\s?0$/);
    expect(screen.getByText("No outcome in this period.")).toBeInTheDocument();
    expect(screen.getByText("No daily entries with pillars in this period.")).toBeInTheDocument();
    expect(screen.getByText("Nothing in progress.")).toBeInTheDocument();
    expect(screen.getByText("Nothing due soon.")).toBeInTheDocument();
    expect(screen.getByText("No targets set for this month.")).toBeInTheDocument();
    expect(region("Books")).toHaveTextContent(/Finished0Pages0Avg ★–/);
    expect(region("Wishlist")).toHaveTextContent(/Pending items0/);
    expect(document.body.textContent).not.toMatch(/NaN|Infinity|undefined/);
  });

  it("starts on the current month with a month picker", async () => {
    await renderPage(<DashboardPage />);
    expect(screen.getByLabelText("Month")).toHaveValue(monthKey(t));
    expect(screen.getByRole("button", { name: "month" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("dashboard with data", () => {
  it("totals finance for the month and breaks outcome down by category and platform", async () => {
    seedEverything();
    await renderPage(<DashboardPage />);
    expect(screen.queryByText("Welcome! Nothing is recorded yet.")).toBeNull();
    expect(screen.getByText("Income").nextElementSibling).toHaveTextContent(/1\.000\.000/);
    expect(screen.getByText("Outcome").nextElementSibling).toHaveTextContent(/300\.000/);
    expect(screen.getByText("Net (income − outcome)").nextElementSibling).toHaveTextContent(/700\.000/);
    expect(screen.getByText("Saved").nextElementSibling).toHaveTextContent(/100\.000/);
    const cat = region("Outcome by category");
    expect(cat).toHaveTextContent(/Makan.*83%/);
    expect(cat).toHaveTextContent(/Transport.*17%/);
    expect(cat).toHaveTextContent(/By platform: Cash .* · Gopay/);
  });

  it("summarises ibadah, daily, books, wishlist, tasks and targets", async () => {
    seedEverything();
    await renderPage(<DashboardPage />);
    expect(region("Ibadah")).toHaveTextContent(/Perfect-day streak1 day/);
    expect(region("Daily reality")).toHaveTextContent(/Days logged1Productive share75%/);
    expect(region("Books")).toHaveTextContent(/Finished1Pages300Avg ★4\.0/);
    expect(region("Books")).toHaveTextContent(/Reading Now · since/);
    expect(region("Wishlist")).toHaveTextContent(/Pending items2/);
    expect(region("Wishlist")).toHaveTextContent(/Pending total.*500\.000/);
    expect(region("Wishlist")).toHaveTextContent("1 item(s) have no price yet.");
    expect(region("Wishlist")).toHaveTextContent(/Bought \(.*\)1 · .*90\.000/);
    expect(region("Tasks")).toHaveTextContent(/Open2Overdue1Done1/);
    expect(region("Tasks")).toHaveTextContent("Upcoming task");
    expect(region("Tasks")).not.toHaveTextContent("Old task");
    const targets = screen.getByRole("region", { name: /^Targets/ });
    expect(targets).toHaveTextContent(/Completed1\/2/);
    expect(targets).toHaveTextContent("✓ Read");
    expect(targets).toHaveTextContent("○ Run");
  });

  it("each card links to its page", async () => {
    seedEverything();
    await renderPage(<DashboardPage />);
    const links = within(region("Books")).getByRole("link", { name: /View all/ });
    expect(links).toHaveAttribute("href", "/book");
    expect(within(region("Tasks")).getByRole("link", { name: /View all/ })).toHaveAttribute("href", "/task");
  });
});

describe("period controls", () => {
  it("switches to the whole year and to all time", async () => {
    seedEverything();
    const { user } = await renderPage(<DashboardPage />);
    await user.click(screen.getByRole("button", { name: "year" }));
    expect(screen.getByRole("button", { name: "year" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByLabelText("Month")).toBeNull();
    expect(screen.getByLabelText("Year")).toHaveValue(t.slice(0, 4));
    expect(screen.getByText("Income").nextElementSibling).toHaveTextContent(/1\.000\.000/);
    await user.click(screen.getByRole("button", { name: "All time" }));
    expect(screen.getByText("All time", { selector: "p" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Year")).toBeNull();
    expect(region("Ibadah")).toHaveTextContent(/5 daily prayers100%/);
  });

  it("a month with no data shows zeros; a future month says ibadah has not started", async () => {
    seedEverything();
    await renderPage(<DashboardPage />);
    fireEvent.change(screen.getByLabelText("Month"), { target: { value: "2999-01" } });
    expect(screen.getByText("Income").nextElementSibling).toHaveTextContent(/^Rp\s?0$/);
    expect(screen.getByText("This period has not started yet.")).toBeInTheDocument();
    expect(screen.getByText("Cash flow 2999")).toBeInTheDocument();
    expect(screen.getByText("January 2999")).toBeInTheDocument();
  });

  it("ignores clearing the month input", async () => {
    await renderPage(<DashboardPage />);
    fireEvent.change(screen.getByLabelText("Month"), { target: { value: "" } });
    expect(screen.getByLabelText("Month")).toHaveValue(monthKey(t));
  });

  it("offers every year present in the finance data", async () => {
    seed("finance", [{ id: "old", date: "2020-06-01", type: "income", amount: 5, platform: "", category: "x", note: "" }]);
    const { user } = await renderPage(<DashboardPage />);
    await user.click(screen.getByRole("button", { name: "year" }));
    const years = within(screen.getByLabelText("Year")).getAllByRole("option").map((o) => o.textContent);
    expect(years).toEqual([t.slice(0, 4), "2020"].sort((a, b) => Number(b) - Number(a)));
    await user.selectOptions(screen.getByLabelText("Year"), "2020");
    expect(screen.getByText("Income").nextElementSibling).toHaveTextContent(/^Rp\s?5$/);
    expect(screen.getByText("Cash flow 2020")).toBeInTheDocument();
  });

  it("shows a negative net in the danger colour", async () => {
    seed("finance", [{ id: "x", date: t, type: "outcome", amount: 100, platform: "", category: "c", note: "" }]);
    await renderPage(<DashboardPage />);
    expect(screen.getByText("Net (income − outcome)").nextElementSibling).toHaveClass("text-rose-700");
  });

  it("copes with unparseable or odd stored data without crashing the page", async () => {
    localStorage.setItem("myjour:v1:finance", "{not json");
    await renderPage(<DashboardPage />);
    expect(screen.getByText("Income").nextElementSibling).toHaveTextContent(/^Rp\s?0$/);
  });
});
