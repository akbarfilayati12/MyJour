import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, addMonths, daysInMonth, fmtDate, monthKey, monthLabel, today } from "../lib/format";
import { renderPage, seed, stored } from "../test/render";
import { IbadahPage } from "./IbadahPage";

afterEach(() => vi.restoreAllMocks());
const t = today();
const sw = (name: string) => screen.getByRole("switch", { name });

describe("IbadahPage", () => {
  it("starts on today with everything unchecked", async () => {
    await renderPage(<IbadahPage />);
    expect(screen.getByLabelText("Date")).toHaveValue(t);
    for (const h of ["Shubuh", "Dzuhur", "Ashar", "Magrib", "Isya"]) expect(sw(h)).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("region", { name: "Daily" })).toHaveTextContent("0/6");
    expect(screen.getByRole("region", { name: "Additional" })).toHaveTextContent("0/4");
    expect(screen.getByRole("button", { name: "Today" })).toBeDisabled();
  });

  it("toggles a habit on and off and stores one record per date+habit", async () => {
    const { user } = await renderPage(<IbadahPage />);
    await user.click(sw("Shubuh"));
    await waitFor(() => expect(sw("Shubuh")).toHaveAttribute("aria-checked", "true"));
    expect(stored("ibadah")).toEqual([expect.objectContaining({ id: `${t}_Shubuh`, date: t, habit: "Shubuh", done: true })]);
    expect(screen.getByRole("region", { name: "Daily" })).toHaveTextContent("1/6");
    await user.click(sw("Shubuh"));
    await waitFor(() => expect(sw("Shubuh")).toHaveAttribute("aria-checked", "false"));
    expect(stored("ibadah")).toHaveLength(1);
    expect(stored("ibadah")[0].done).toBe(false);
  });

  it("shows records saved earlier", async () => {
    seed("ibadah", [{ id: `${t}_Dhuha`, date: t, habit: "Dhuha", done: true }]);
    await renderPage(<IbadahPage />);
    expect(sw("Dhuha")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("region", { name: "Additional" })).toHaveTextContent("1/4");
  });

  it("moves between days with the arrows, the date picker and Today", async () => {
    const { user } = await renderPage(<IbadahPage />);
    await user.click(screen.getByRole("button", { name: "Previous day" }));
    expect(screen.getByLabelText("Date")).toHaveValue(addDays(t, -1));
    expect(screen.getByRole("button", { name: "Today" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Next day" }));
    expect(screen.getByLabelText("Date")).toHaveValue(t);
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-02-10" } });
    expect(screen.getByLabelText("Date")).toHaveValue("2026-02-10");
    expect(screen.getByText(/Tuesday, 10 Feb 2026/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "" } }); // clearing is ignored
    expect(screen.getByLabelText("Date")).toHaveValue("2026-02-10");
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(screen.getByLabelText("Date")).toHaveValue(t);
  });

  it("checks a past day without touching today", async () => {
    const { user } = await renderPage(<IbadahPage />);
    await user.click(screen.getByRole("button", { name: "Previous day" }));
    await user.click(sw("Isya"));
    await waitFor(() => expect(stored("ibadah")).toHaveLength(1));
    expect(stored("ibadah")[0]).toMatchObject({ date: addDays(t, -1), habit: "Isya", done: true });
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(sw("Isya")).toHaveAttribute("aria-checked", "false");
  });

  describe("month overview", () => {
    const grid = () => screen.getByRole("region", { name: "Month overview" });

    it("has a column per day of the month and a row per habit", async () => {
      await renderPage(<IbadahPage />);
      const month = monthKey(t);
      expect(within(grid()).getByRole("heading", { name: monthLabel(month) })).toBeInTheDocument();
      expect(within(grid()).getAllByRole("button", { name: /^Go to / })).toHaveLength(daysInMonth(month));
      expect(within(grid()).getAllByRole("row")).toHaveLength(1 + 10);
    });

    it("toggles any day from the grid and updates the row total", async () => {
      const { user } = await renderPage(<IbadahPage />);
      const month = monthKey(t);
      const d1 = `${month}-01`;
      const d2 = `${month}-02`;
      await user.click(within(grid()).getByRole("button", { name: `Shubuh on ${fmtDate(d1)}: not done` }));
      await user.click(within(grid()).getByRole("button", { name: `Shubuh on ${fmtDate(d2)}: not done` }));
      await waitFor(() => expect(within(grid()).getByRole("button", { name: `Shubuh on ${fmtDate(d2)}: done` })).toHaveAttribute("aria-pressed", "true"));
      const row = within(grid()).getByRole("row", { name: /^Shubuh/ });
      const cells = within(row).getAllByRole("cell");
      expect(cells.at(-1)).toHaveTextContent("2");
    });

    it("jumps to a day from its number", async () => {
      const { user } = await renderPage(<IbadahPage />);
      const d = `${monthKey(t)}-15`;
      await user.click(within(grid()).getByRole("button", { name: `Go to ${fmtDate(d)}` }));
      expect(screen.getByLabelText("Date")).toHaveValue(d);
    });

    it("pages between months", async () => {
      const { user } = await renderPage(<IbadahPage />);
      const month = monthKey(t);
      await user.click(within(grid()).getByRole("button", { name: "Previous month" }));
      expect(screen.getByLabelText("Date")).toHaveValue(`${addMonths(month, -1)}-01`);
      expect(within(grid()).getByRole("heading", { name: monthLabel(addMonths(month, -1)) })).toBeInTheDocument();
      await user.click(within(grid()).getByRole("button", { name: "Next month" }));
      await user.click(within(grid()).getByRole("button", { name: "Next month" }));
      expect(within(grid()).getByRole("heading", { name: monthLabel(addMonths(month, 1)) })).toBeInTheDocument();
    });

    it("handles February in a leap year", async () => {
      await renderPage(<IbadahPage />);
      fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2028-02-10" } });
      expect(within(grid()).getAllByRole("button", { name: /^Go to / })).toHaveLength(29);
      fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-02-10" } });
      expect(within(grid()).getAllByRole("button", { name: /^Go to / })).toHaveLength(28);
    });
  });

  it("shows the storage error when saving fails, and clears it on the next try", async () => {
    const { user } = await renderPage(<IbadahPage />);
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage full");
    });
    await user.click(sw("Shubuh"));
    expect(await screen.findByRole("alert")).toHaveTextContent("storage full");
    expect(sw("Shubuh")).toHaveAttribute("aria-checked", "false");
    spy.mockRestore();
    await user.click(sw("Shubuh"));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});
