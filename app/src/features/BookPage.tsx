import { EntityPage } from "../components/EntityPage";
import { Badge } from "../components/ui";
import type { Column } from "../components/DataList";
import { fmtDate, fmtNum, today } from "../lib/format";
import type { Entity } from "../lib/schema";

type Row = Entity<"book">;
const GENRES = ["Novel", "Psychology", "Idea", "Self Development", "Finance", "History", "Religion"];
const stars = (n: number) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "–");

const columns: Column<Row>[] = [
  { key: "title", label: "Title", value: (r) => r.title, primary: true },
  { key: "author", label: "Author", value: (r) => r.author },
  { key: "status", label: "Status", value: (r) => r.status, render: (r) => <Badge tone={r.status === "Finished" ? "green" : "blue"}>{r.status}</Badge> },
  { key: "rating", label: "Rating", value: (r) => r.rating, render: (r) => <span className={r.rating ? "text-warn" : "text-muted"} aria-label={`${r.rating} of 5`}>{stars(r.rating)}</span> },
  { key: "pages", label: "Pages", align: "right", value: (r) => r.pages ?? "", render: (r) => (r.pages ? fmtNum(r.pages) : "–") },
  { key: "genre", label: "Genre", value: (r) => r.genre },
  { key: "source", label: "Source", value: (r) => r.source, desktopOnly: true },
  { key: "start", label: "Started", value: (r) => r.startDate, render: (r) => fmtDate(r.startDate), desktopOnly: true },
  { key: "end", label: "Finished", value: (r) => r.endDate, render: (r) => fmtDate(r.endDate) },
];

export function BookPage() {
  return (
    <EntityPage
      collection="book"
      title="Books"
      subtitle="Reading list, ratings and what each book taught you"
      singular="book"
      columns={columns}
      defaultSort={{ key: "start", dir: "desc" }}
      searchText={(r) => `${r.title} ${r.author} ${r.genre} ${r.source} ${r.status} ${r.essence}`}
      filters={[
        { key: "status", label: "Status", value: (r) => r.status, options: ["Reading", "Finished"] },
        { key: "genre", label: "Genre", value: (r) => r.genre },
        { key: "source", label: "Source", value: (r) => r.source, options: ["Buy", "Borrow", "Free"] },
      ]}
      makeDraft={() => ({ title: "", author: "", source: "Buy", pages: null, status: "Reading", rating: 0, genre: "", startDate: today(), endDate: "", essence: "" })}
      fields={[
        { key: "title", label: "Title", type: "text", required: true, full: true },
        { key: "author", label: "Author", type: "text" },
        { key: "genre", label: "Genre", type: "suggest", options: GENRES, suggestFrom: (r: Row) => r.genre },
        { key: "source", label: "Source", type: "select", required: true, options: ["Buy", "Borrow", "Free"] },
        { key: "pages", label: "Total pages", type: "number" },
        { key: "status", label: "Status", type: "select", required: true, options: ["Reading", "Finished"] },
        { key: "rating", label: "Rating", type: "rating" },
        { key: "startDate", label: "Start date", type: "date" },
        { key: "endDate", label: "End date", type: "date" },
        { key: "essence", label: "Essence", type: "textarea", hint: "Your key takeaways" },
      ]}
      rowActions={(r, patch) =>
        r.status === "Reading" ? (
          <button type="button" className="btn btn-ghost min-h-9 px-3" onClick={() => patch({ status: "Finished", endDate: r.endDate || today() })}>
            Mark finished
          </button>
        ) : null
      }
    />
  );
}
