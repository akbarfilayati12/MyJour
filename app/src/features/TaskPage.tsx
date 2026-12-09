import { EntityPage } from "../components/EntityPage";
import { Badge, type Tone } from "../components/ui";
import type { Column } from "../components/DataList";
import { fmtDate, today } from "../lib/format";
import type { Entity } from "../lib/schema";

type Row = Entity<"task">;
const PRIORITY_TONE: Record<Row["priority"], Tone> = { low: "slate", medium: "amber", high: "red" };
const STATUS_TONE: Record<Row["status"], Tone> = { todo: "slate", doing: "blue", done: "green" };
const PRIORITY_RANK: Record<Row["priority"], number> = { low: 1, medium: 2, high: 3 };
const overdue = (r: Row) => r.status !== "done" && r.due !== "" && r.due < today();

const columns: Column<Row>[] = [
  { key: "title", label: "Task", value: (r) => r.title, primary: true, render: (r) => <span className={r.status === "done" ? "text-slate-400 line-through" : ""}>{r.title}</span> },
  {
    key: "due",
    label: "Due",
    value: (r) => r.due,
    render: (r) => (r.due ? <span className={overdue(r) ? "font-medium text-red-600" : ""}>{fmtDate(r.due)}{overdue(r) ? " · overdue" : ""}</span> : "–"),
  },
  { key: "priority", label: "Priority", value: (r) => PRIORITY_RANK[r.priority], render: (r) => <Badge tone={PRIORITY_TONE[r.priority]}>{r.priority}</Badge> },
  { key: "status", label: "Status", value: (r) => r.status, render: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge> },
  { key: "note", label: "Note", value: (r) => r.note, desktopOnly: true },
];

export function TaskPage() {
  return (
    <EntityPage
      collection="task"
      title="Tasks"
      subtitle="Things to get done"
      singular="task"
      columns={columns}
      defaultSort={{ key: "due", dir: "asc" }}
      searchText={(r) => `${r.title} ${r.note} ${r.status} ${r.priority} ${r.due}`}
      filters={[
        { key: "status", label: "Status", value: (r) => r.status, options: ["todo", "doing", "done"] },
        { key: "priority", label: "Priority", value: (r) => r.priority, options: ["high", "medium", "low"] },
      ]}
      makeDraft={() => ({ title: "", due: "", status: "todo", priority: "medium", note: "" })}
      fields={[
        { key: "title", label: "Task", type: "text", required: true, full: true },
        { key: "due", label: "Due date", type: "date" },
        { key: "priority", label: "Priority", type: "select", required: true, options: ["high", "medium", "low"] },
        { key: "status", label: "Status", type: "select", required: true, options: ["todo", "doing", "done"] },
        { key: "note", label: "Note", type: "textarea" },
      ]}
      rowActions={(r, patch) =>
        r.status === "done" ? (
          <button type="button" className="btn btn-ghost min-h-9 px-3" onClick={() => patch({ status: "todo" })}>
            Reopen
          </button>
        ) : (
          <button type="button" className="btn btn-ghost min-h-9 px-3" onClick={() => patch({ status: "done" })}>
            Mark done
          </button>
        )
      }
    />
  );
}
