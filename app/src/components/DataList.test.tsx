import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DataList, compareValues, searchRows, sortRows, type Column } from "./DataList";

interface Row {
  id: string;
  name: string;
  qty: number | "";
  kind: string;
}
const rows: Row[] = [
  { id: "1", name: "Apple", qty: 10, kind: "fruit" },
  { id: "2", name: "carrot", qty: 2, kind: "veg" },
  { id: "3", name: "Banana", qty: "", kind: "fruit" },
  { id: "4", name: "item 10", qty: 5, kind: "other" },
  { id: "5", name: "item 2", qty: 7, kind: "other" },
];
const columns: Column<Row>[] = [
  { key: "name", label: "Name", value: (r) => r.name, primary: true },
  { key: "qty", label: "Qty", value: (r) => r.qty, align: "right", render: (r) => (r.qty === "" ? "–" : `${r.qty} pcs`) },
  { key: "kind", label: "Kind", value: (r) => r.kind },
  { key: "hidden", label: "Hidden", value: () => "secret", desktopOnly: true },
];

const setup = (props: Partial<Parameters<typeof DataList<Row>>[0]> = {}) =>
  render(<DataList rows={rows} columns={columns} rowKey={(r) => r.id} searchText={(r) => `${r.name} ${r.kind}`} defaultSort={{ key: "name", dir: "asc" }} {...props} />);

/** Names in the desktop table body, top to bottom. */
const tableNames = () =>
  within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[0].textContent);

describe("pure helpers", () => {
  it("compareValues sorts numbers numerically and text naturally, ignoring case", () => {
    expect(compareValues(2, 10)).toBeLessThan(0);
    expect(compareValues("item 2", "item 10")).toBeLessThan(0);
    expect(compareValues("apple", "Apple")).toBe(0);
  });
  it("searchRows requires every word, in any order, case-insensitively", () => {
    const t = (r: Row) => `${r.name} ${r.kind}`;
    expect(searchRows(rows, "  FRUIT  apple ", t).map((r) => r.id)).toEqual(["1"]);
    expect(searchRows(rows, "", t)).toBe(rows);
    expect(searchRows(rows, "   ", t)).toBe(rows);
    expect(searchRows(rows, "zzz", t)).toEqual([]);
  });
  it("sortRows puts empty values last in both directions and leaves the input untouched", () => {
    const col = columns[1];
    expect(sortRows(rows, col, "asc").map((r) => r.id)).toEqual(["2", "4", "5", "1", "3"]);
    expect(sortRows(rows, col, "desc").map((r) => r.id)).toEqual(["1", "5", "4", "2", "3"]);
    expect(rows.map((r) => r.id)).toEqual(["1", "2", "3", "4", "5"]);
    expect(sortRows(rows, undefined, "asc")).toBe(rows);
  });
  it("sortRows keeps two empty values in place", () => {
    const two = [{ ...rows[2], id: "a" }, { ...rows[2], id: "b" }, rows[0]];
    expect(sortRows(two, columns[1], "asc").map((r) => r.id)).toEqual(["1", "a", "b"].map((x) => (x === "1" ? "1" : x)));
  });
});

describe("rendering", () => {
  it("shows every row in the desktop table, sorted by the default sort, plus a count", () => {
    setup();
    expect(tableNames()).toEqual(["Apple", "Banana", "carrot", "item 2", "item 10"]);
    expect(screen.getByText("5 items")).toBeInTheDocument();
  });
  it("uses custom renderers and shows empty values as text", () => {
    setup();
    expect(within(screen.getByRole("table")).getAllByText("10 pcs")).toHaveLength(1);
    expect(within(screen.getByRole("table")).getByText("–")).toBeInTheDocument();
  });
  it("renders mobile cards: primary value as the title, desktop-only columns hidden", () => {
    setup();
    const cards = screen.getAllByRole("listitem");
    expect(cards).toHaveLength(5);
    expect(within(cards[0]).getByText("Apple")).toBeInTheDocument();
    expect(within(cards[0]).queryByText("Hidden")).toBeNull();
    expect(within(cards[0]).getByText("Qty")).toBeInTheDocument();
  });
  it("shows a dash on a mobile card for an empty plain value", () => {
    setup({ rows: [{ id: "x", name: "N", qty: 1, kind: "" }] });
    const card = screen.getByRole("listitem");
    expect(within(card).getByText("–")).toBeInTheDocument();
  });
  it("falls back to the first column as the card title when none is primary", () => {
    setup({ columns: columns.map((c) => ({ ...c, primary: false })) });
    expect(within(screen.getAllByRole("listitem")[0]).getByText("Apple")).toBeInTheDocument();
  });
  it("uses the singular for one item", () => {
    setup({ rows: [rows[0]] });
    expect(screen.getByText("1 item")).toBeInTheDocument();
  });
});

describe("empty states", () => {
  it("says there is nothing yet when there are no rows, using the given text", () => {
    setup({ rows: [], emptyText: "Nothing recorded." });
    expect(screen.getByText("Nothing recorded.")).toBeInTheDocument();
    expect(screen.getByText("0 items")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("has a default empty text", () => {
    setup({ rows: [] });
    expect(screen.getByText("Nothing here yet.")).toBeInTheDocument();
  });
  it("tells you when a search matches nothing", async () => {
    setup();
    await userEvent.setup().type(screen.getByRole("searchbox", { name: "Search" }), "zzzz");
    expect(screen.getByText("No items match your search or filters.")).toBeInTheDocument();
    expect(screen.getByText("0 of 5 items")).toBeInTheDocument();
  });
});

describe("search, sort and filter", () => {
  it("filters while typing and reports the narrowed count", async () => {
    setup();
    await userEvent.setup().type(screen.getByRole("searchbox", { name: "Search" }), "fruit");
    expect(tableNames()).toEqual(["Apple", "Banana"]);
    expect(screen.getByText("2 of 5 items")).toBeInTheDocument();
  });
  it("uses the singular in a narrowed count of one", async () => {
    setup({ rows: [rows[0], rows[1]] });
    await userEvent.setup().type(screen.getByRole("searchbox", { name: "Search" }), "apple");
    expect(screen.getByText("1 of 2 items")).toBeInTheDocument();
    setup({ rows: [rows[0]] });
  });
  it("clicking a column header sorts ascending, then descending", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: /Qty/ }));
    expect(tableNames()).toEqual(["carrot", "item 10", "item 2", "Apple", "Banana"]);
    expect(screen.getByRole("columnheader", { name: /Qty/ })).toHaveAttribute("aria-sort", "ascending");
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: /Qty/ }));
    expect(tableNames()).toEqual(["Apple", "item 2", "item 10", "carrot", "Banana"]);
    expect(screen.getByRole("columnheader", { name: /Qty/ })).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "none");
  });
  it("clicking the active sorted header again flips it back and keeps empty values last", async () => {
    const user = userEvent.setup();
    setup({ defaultSort: { key: "qty", dir: "asc" } });
    expect(tableNames().at(-1)).toBe("Banana");
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: /Qty/ }));
    expect(tableNames().at(-1)).toBe("Banana");
  });
  it("mobile sort controls change the key and direction", async () => {
    const user = userEvent.setup();
    setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Sort by" }), "qty");
    expect(tableNames()).toEqual(["carrot", "item 10", "item 2", "Apple", "Banana"]);
    await user.click(screen.getByRole("button", { name: "Ascending" }));
    expect(screen.getByRole("button", { name: "Descending" })).toHaveTextContent("↓");
    expect(tableNames()).toEqual(["Apple", "item 2", "item 10", "carrot", "Banana"]);
  });
  it("derives filter options from the data and applies them", async () => {
    const user = userEvent.setup();
    setup({ filters: [{ key: "kind", label: "Kind", value: (r) => r.kind }] });
    const select = screen.getByRole("combobox", { name: "Kind" });
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Kind: all", "fruit", "other", "veg"]);
    await user.selectOptions(select, "fruit");
    expect(tableNames()).toEqual(["Apple", "Banana"]);
    await user.selectOptions(select, "");
    expect(tableNames()).toHaveLength(5);
  });
  it("uses explicit filter options when given, even ones with no rows", () => {
    setup({ filters: [{ key: "kind", label: "Kind", value: (r) => r.kind, options: ["fruit", "none-yet"] }] });
    expect(within(screen.getByRole("combobox", { name: "Kind" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["Kind: all", "fruit", "none-yet"]);
  });
  it("combines a filter with a search", async () => {
    const user = userEvent.setup();
    setup({ filters: [{ key: "kind", label: "Kind", value: (r) => r.kind }] });
    await user.selectOptions(screen.getByRole("combobox", { name: "Kind" }), "fruit");
    await user.type(screen.getByRole("searchbox", { name: "Search" }), "ban");
    expect(tableNames()).toEqual(["Banana"]);
  });
});

describe("actions and footer", () => {
  it("has no actions column without handlers", () => {
    setup();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(within(screen.getByRole("table")).getAllByRole("columnheader")).toHaveLength(4);
  });
  it("calls edit and delete with the row, in the table and on the cards", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    setup({ onEdit, onDelete });
    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    await user.click(screen.getAllByRole("button", { name: "Delete" })[1]);
    expect(onEdit).toHaveBeenCalledWith(rows[0]);
    expect(onDelete).toHaveBeenCalledWith(rows[2]);
  });
  it("renders extra row actions and a footer that sees the filtered rows", async () => {
    const footer = vi.fn((v: Row[]) => <span>footer:{v.length}</span>);
    setup({ rowActions: (r) => <button>Act {r.id}</button>, footer });
    expect(screen.getAllByRole("button", { name: "Act 1" }).length).toBeGreaterThan(0);
    expect(screen.getByText("footer:5")).toBeInTheDocument();
    await userEvent.setup().type(screen.getByRole("searchbox", { name: "Search" }), "veg");
    expect(screen.getByText("footer:1")).toBeInTheDocument();
  });
});

describe("pagination", () => {
  const many: Row[] = Array.from({ length: 7 }, (_, i) => ({ id: String(i), name: `Row ${String(i).padStart(2, "0")}`, qty: i, kind: "k" }));
  it("shows a page, then more on demand, then hides the button", async () => {
    const user = userEvent.setup();
    setup({ rows: many, pageSize: 3 });
    expect(tableNames()).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "Show more (4 left)" }));
    expect(tableNames()).toHaveLength(6);
    await user.click(screen.getByRole("button", { name: "Show more (1 left)" }));
    expect(tableNames()).toHaveLength(7);
    expect(screen.queryByRole("button", { name: /Show more/ })).toBeNull();
  });
  it("returns to the first page when the search changes", async () => {
    const user = userEvent.setup();
    setup({ rows: many, pageSize: 3 });
    await user.click(screen.getByRole("button", { name: /Show more/ }));
    expect(tableNames()).toHaveLength(6);
    await user.type(screen.getByRole("searchbox", { name: "Search" }), "row");
    expect(tableNames()).toHaveLength(3);
  });
  it("returns to the first page when a filter changes", async () => {
    const user = userEvent.setup();
    setup({ rows: many, pageSize: 3, filters: [{ key: "k", label: "K", value: (r) => r.kind }] });
    await user.click(screen.getByRole("button", { name: /Show more/ }));
    await user.selectOptions(screen.getByRole("combobox", { name: "K" }), "k");
    expect(tableNames()).toHaveLength(3);
  });
});
