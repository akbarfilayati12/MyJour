import { EntityPage } from "../components/EntityPage";
import { Progress } from "../components/ui";
import type { Column } from "../components/DataList";
import { monthKey, monthLabel, today } from "../lib/format";
import type { Entity } from "../lib/schema";

type Row = Entity<"monthly">;
const filled = (r: Row) => r.targets.filter((t) => t.text.trim());

const columns: Column<Row>[] = [
  { key: "month", label: "Month", value: (r) => r.month, render: (r) => monthLabel(r.month), primary: true },
  {
    key: "targets",
    label: "Targets",
    value: (r) => (filled(r).length ? filled(r).filter((t) => t.done).length / filled(r).length : -1),
    render: (r) => {
      const f = filled(r);
      if (!f.length) return <span className="text-slate-400">No targets</span>;
      const done = f.filter((t) => t.done).length;
      return (
        <div className="w-40 max-w-full space-y-1">
          <span className="text-xs text-slate-600">
            {done}/{f.length} done
          </span>
          <Progress value={done / f.length} />
        </div>
      );
    },
  },
  { key: "summary", label: "Summary", value: (r) => r.summary, render: (r) => (r.summary.length > 120 ? `${r.summary.slice(0, 120)}…` : r.summary || "–"), desktopOnly: true },
];

export function MonthlyPage() {
  return (
    <EntityPage
      collection="monthly"
      title="Monthly"
      subtitle="Targets and a short summary for each month"
      singular="monthly review"
      columns={columns}
      defaultSort={{ key: "month", dir: "desc" }}
      searchText={(r) => `${r.month} ${monthLabel(r.month)} ${r.summary} ${r.targets.map((t) => t.text).join(" ")}`}
      makeDraft={() => ({ month: monthKey(today()), targets: [{ text: "", done: false }], summary: "" })}
      idFor={(d) => d.month}
      idErrorField="month"
      fields={[
        { key: "month", label: "Month", type: "month", required: true, lockWhenEditing: true },
        { key: "targets", label: "Targets", type: "targets" },
        { key: "summary", label: "Summary", type: "textarea", hint: "What happened this month?" },
      ]}
    />
  );
}
