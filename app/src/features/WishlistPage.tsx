import { EntityPage } from "../components/EntityPage";
import { Badge } from "../components/ui";
import type { Column } from "../components/DataList";
import { fmtDate, fmtMoney, today } from "../lib/format";
import type { Entity } from "../lib/schema";

type Row = Entity<"wishlist">;
const CATEGORIES = ["Buku", "Tools", "Fashion", "Gadget", "Healthy", "Pendidikan", "Transportasi"];
const money = (n: number | null) => (n === null ? "–" : fmtMoney(n));

const columns: Column<Row>[] = [
  { key: "item", label: "Item", value: (r) => r.item, primary: true },
  { key: "category", label: "Category", value: (r) => r.category },
  { key: "status", label: "Status", value: (r) => (r.bought ? "Bought" : "Pending"), render: (r) => <Badge tone={r.bought ? "green" : "amber"}>{r.bought ? "Bought" : "Pending"}</Badge> },
  { key: "price", label: "Price", align: "right", value: (r) => r.price ?? "", render: (r) => money(r.price) },
  { key: "date", label: "Added", value: (r) => r.date, render: (r) => fmtDate(r.date), desktopOnly: true },
  { key: "realDate", label: "Bought on", value: (r) => r.realDate, render: (r) => fmtDate(r.realDate), desktopOnly: true },
  { key: "realPrice", label: "Paid", align: "right", value: (r) => r.realPrice ?? "", render: (r) => money(r.realPrice), desktopOnly: true },
];

export function WishlistPage() {
  return (
    <EntityPage
      collection="wishlist"
      title="Wishlist"
      subtitle="Things you want, and what you actually paid"
      singular="wish"
      columns={columns}
      defaultSort={{ key: "date", dir: "desc" }}
      searchText={(r) => `${r.item} ${r.category} ${r.note} ${r.bought ? "bought" : "pending"}`}
      filters={[
        { key: "status", label: "Status", value: (r) => (r.bought ? "Bought" : "Pending"), options: ["Pending", "Bought"] },
        { key: "category", label: "Category", value: (r) => r.category },
      ]}
      makeDraft={() => ({ item: "", category: "", date: today(), price: null, bought: false, realDate: "", realPrice: null, note: "" })}
      fields={[
        { key: "item", label: "Item", type: "text", required: true, full: true },
        { key: "category", label: "Category", type: "suggest", options: CATEGORIES, suggestFrom: (r: Row) => r.category },
        { key: "date", label: "Date added", type: "date", required: true },
        { key: "price", label: "Expected price (Rp)", type: "number" },
        { key: "note", label: "Note", type: "text" },
        { key: "bought", label: "Already bought", type: "checkbox" },
        { key: "realDate", label: "Bought on", type: "date", showIf: (d) => Boolean(d.bought) },
        { key: "realPrice", label: "Price paid (Rp)", type: "number", showIf: (d) => Boolean(d.bought) },
      ]}
      rowActions={(r, patch) =>
        r.bought ? null : (
          <button type="button" className="btn btn-ghost min-h-9 px-3" onClick={() => patch({ bought: true, realDate: today(), realPrice: r.price })}>
            Mark bought
          </button>
        )
      }
      footer={(v) => {
        const pending = v.filter((r) => !r.bought);
        return (
          <span>
            Pending: <b>{pending.length}</b> items · <b>{fmtMoney(pending.reduce((s, r) => s + (r.price ?? 0), 0))}</b>
          </span>
        );
      }}
    />
  );
}
