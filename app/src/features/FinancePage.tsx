import { useMemo } from "react";
import { EntityPage } from "../components/EntityPage";
import { Badge, type Tone } from "../components/ui";
import type { Column } from "../components/DataList";
import { fmtDate, fmtMoney, monthKey, today } from "../lib/format";
import { useCollection } from "../lib/store";
import type { Entity } from "../lib/schema";

type Row = Entity<"finance">;

const TYPE_TONE: Record<Row["type"], Tone> = { income: "green", outcome: "red", saving: "blue" };
const TYPE_LABEL: Record<Row["type"], string> = { income: "Income", outcome: "Outcome", saving: "Saving" };

const CATEGORIES = ["Kebutuhan", "Konsumtif", "Transportasi", "Berbagi", "Pemasukan", "Cicilan", "Tabungan", "Investasi Diri"];
const PLATFORMS = ["Mandiri", "BCA", "Dana", "Gopay", "Cash", "Shopeepay", "Ovo"];

const dupKey = (r: Row) => [r.date, r.type, r.amount, r.platform, r.category, r.note.toLowerCase()].join("|");

export function FinancePage() {
  const rows = useCollection("finance");
  const dupes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(dupKey(r), (counts.get(dupKey(r)) ?? 0) + 1);
    return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([k]) => k));
  }, [rows]);

  const columns: Column<Row>[] = [
    { key: "date", label: "Date", value: (r) => r.date, render: (r) => fmtDate(r.date), primary: true },
    { key: "type", label: "Type", value: (r) => r.type, render: (r) => <Badge tone={TYPE_TONE[r.type]}>{TYPE_LABEL[r.type]}</Badge> },
    { key: "category", label: "Category", value: (r) => r.category },
    { key: "platform", label: "Platform", value: (r) => r.platform },
    {
      key: "note",
      label: "Note",
      value: (r) => r.note,
      render: (r) => (
        <span>
          {r.note || "–"}{" "}
          {dupes.has(dupKey(r)) && (
            <span title="Another entry has the same date, amount, platform and note">
              <Badge tone="amber">Possible duplicate</Badge>
            </span>
          )}
        </span>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      align: "right",
      value: (r) => r.amount,
      render: (r) => <span className={r.type === "income" ? "text-emerald-700" : r.type === "saving" ? "text-sky-700" : "text-slate-900"}>{fmtMoney(r.amount)}</span>,
    },
  ];

  return (
    <EntityPage
      collection="finance"
      title="Finance"
      subtitle="Income, outcome and savings"
      singular="transaction"
      columns={columns}
      defaultSort={{ key: "date", dir: "desc" }}
      searchText={(r) => `${r.date} ${fmtDate(r.date)} ${TYPE_LABEL[r.type]} ${r.category} ${r.platform} ${r.note} ${r.amount}`}
      filters={[
        { key: "month", label: "Month", value: (r) => monthKey(r.date), options: [...new Set(rows.map((r) => monthKey(r.date)))].sort().reverse() },
        { key: "type", label: "Type", value: (r) => r.type, options: ["income", "outcome", "saving"] },
        { key: "category", label: "Category", value: (r) => r.category },
        { key: "platform", label: "Platform", value: (r) => r.platform },
      ]}
      makeDraft={() => ({ date: today(), type: "outcome", amount: null as unknown as number, platform: "", category: "", note: "" })}
      fields={[
        { key: "date", label: "Date", type: "date", required: true },
        {
          key: "type",
          label: "Type",
          type: "select",
          required: true,
          options: [
            { value: "outcome", label: "Outcome (expense)" },
            { value: "income", label: "Income" },
            { value: "saving", label: "Saving" },
          ],
        },
        { key: "amount", label: "Amount (Rp)", type: "number", required: true, placeholder: "e.g. 25000" },
        { key: "category", label: "Category", type: "suggest", required: true, options: CATEGORIES, suggestFrom: (r: Row) => r.category },
        { key: "platform", label: "Platform", type: "suggest", options: PLATFORMS, suggestFrom: (r: Row) => r.platform, hint: "Bank, e-wallet or cash" },
        { key: "note", label: "Note", type: "suggest", suggestFrom: (r: Row) => r.note },
      ]}
      footer={(v) => {
        const sum = (t: Row["type"]) => v.filter((r) => r.type === t).reduce((s, r) => s + r.amount, 0);
        return (
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <span>Income: <b className="text-emerald-700">{fmtMoney(sum("income"))}</b></span>
            <span>Outcome: <b>{fmtMoney(sum("outcome"))}</b></span>
            <span>Saving: <b className="text-sky-700">{fmtMoney(sum("saving"))}</b></span>
            <span className="text-slate-500">across {v.length} shown entries</span>
          </div>
        );
      }}
    />
  );
}
