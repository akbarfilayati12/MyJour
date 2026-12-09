import { EntityPage } from "../components/EntityPage";
import { Badge } from "../components/ui";
import type { Column } from "../components/DataList";
import { fmtDate, fmtWeekday, today } from "../lib/format";
import { emptySlots, type Entity } from "../lib/schema";

type Row = Entity<"daily">;

const excerpt = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n)}…` : s);
const doneSlots = (r: Row) => r.real.filter((s) => s.pillar || s.activity.trim());

const columns: Column<Row>[] = [
  {
    key: "date",
    label: "Date",
    value: (r) => r.date,
    primary: true,
    render: (r) => (
      <span>
        {fmtDate(r.date)} <span className="text-slate-500">· {fmtWeekday(r.date)}</span>
      </span>
    ),
  },
  {
    key: "productive",
    label: "Productive slots",
    align: "right",
    value: (r) => r.real.filter((s) => s.pillar === "Productive").length,
    render: (r) => {
      const filled = doneSlots(r).length;
      const prod = r.real.filter((s) => s.pillar === "Productive").length;
      return filled ? <Badge tone={prod >= 3 ? "green" : prod ? "amber" : "slate"}>{`${prod}/${filled}`}</Badge> : <span className="text-slate-400">–</span>;
    },
  },
  { key: "reality", label: "Reality", value: (r) => doneSlots(r).map((s) => s.activity).join(" "), render: (r) => excerpt(doneSlots(r).map((s) => s.activity.trim()).filter(Boolean).join(" · ")) || "–", desktopOnly: true },
  { key: "note", label: "Reflection", value: (r) => r.realNote, render: (r) => excerpt(r.realNote) || "–" },
];

export function DailyPage() {
  return (
    <EntityPage
      collection="daily"
      title="Daily"
      subtitle="Plan the day, then log what really happened"
      singular="daily entry"
      columns={columns}
      defaultSort={{ key: "date", dir: "desc" }}
      searchText={(r) => [r.date, fmtDate(r.date), fmtWeekday(r.date), r.planNote, r.realNote, ...r.plan.flatMap((s) => [s.pillar, s.activity]), ...r.real.flatMap((s) => [s.pillar, s.activity])].join(" ")}
      makeDraft={() => ({ date: today(), plan: emptySlots(), planNote: "", real: emptySlots(), realNote: "" })}
      idFor={(d) => d.date}
      idErrorField="date"
      fields={[
        { key: "date", label: "Date", type: "date", required: true, lockWhenEditing: true, hint: "One entry per day" },
        { key: "plan", label: "Planning", type: "slots" },
        { key: "planNote", label: "Planning note", type: "textarea" },
        { key: "real", label: "Reality", type: "slots" },
        { key: "realNote", label: "Reflection", type: "textarea" },
      ]}
    />
  );
}
