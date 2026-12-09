import { useMemo, useState, type ReactNode } from "react";
import { cx } from "./ui";

export interface Column<T> {
  key: string;
  label: string;
  /** Plain value used for sorting. */
  value: (row: T) => string | number;
  render?: (row: T) => ReactNode;
  align?: "right";
  /** Shown as the card title on mobile. */
  primary?: boolean;
  /** Hidden in the mobile card (still searchable/sortable). */
  desktopOnly?: boolean;
}

export interface ListFilter<T> {
  key: string;
  label: string;
  value: (row: T) => string;
  options?: string[];
}

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  searchText: (row: T) => string;
  defaultSort: { key: string; dir: "asc" | "desc" };
  filters?: ListFilter<T>[];
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  rowActions?: (row: T) => ReactNode;
  footer?: (visible: T[]) => ReactNode;
  emptyText?: string;
  pageSize?: number;
}

export function compareValues(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export function searchRows<T>(rows: T[], query: string, text: (r: T) => string): T[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return rows;
  return rows.filter((r) => {
    const hay = text(r).toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

export function sortRows<T>(rows: T[], col: Column<T> | undefined, dir: "asc" | "desc"): T[] {
  if (!col) return rows;
  const sign = dir === "asc" ? 1 : -1;
  // Empty values always go last, regardless of direction.
  return [...rows].sort((a, b) => {
    const va = col.value(a);
    const vb = col.value(b);
    const ea = va === "" || va === undefined;
    const eb = vb === "" || vb === undefined;
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
    return sign * compareValues(va, vb);
  });
}

export function DataList<T>({
  rows,
  columns,
  rowKey,
  searchText,
  defaultSort,
  filters = [],
  onEdit,
  onDelete,
  rowActions,
  footer,
  emptyText = "Nothing here yet.",
  pageSize = 50,
}: Props<T>) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(defaultSort);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [limit, setLimit] = useState(pageSize);

  const filterOptions = useMemo(
    () =>
      filters.map((f) => ({
        ...f,
        opts: f.options ?? [...new Set(rows.map(f.value).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
      })),
    [filters, rows],
  );

  const visible = useMemo(() => {
    let out = rows;
    for (const f of filters) {
      const v = filterValues[f.key];
      if (v) out = out.filter((r) => f.value(r) === v);
    }
    out = searchRows(out, query, searchText);
    return sortRows(out, columns.find((c) => c.key === sort.key), sort.dir);
  }, [rows, filters, filterValues, query, searchText, columns, sort]);

  const shown = visible.slice(0, limit);
  const hasActions = Boolean(onEdit || onDelete || rowActions);
  const toggleSort = (key: string) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  const primary = columns.find((c) => c.primary) ?? columns[0];

  const actionsFor = (row: T) => (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {rowActions?.(row)}
      {onEdit && (
        <button type="button" className="btn btn-ghost min-h-9 px-3" onClick={() => onEdit(row)}>
          Edit
        </button>
      )}
      {onDelete && (
        <button type="button" className="btn btn-danger min-h-9 px-3" onClick={() => onDelete(row)}>
          Delete
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          className="input min-w-0 flex-1 basis-48"
          placeholder="Search…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(pageSize);
          }}
          aria-label="Search"
        />
        {filterOptions.map((f) => (
          <select
            key={f.key}
            className="input w-auto"
            aria-label={f.label}
            value={filterValues[f.key] ?? ""}
            onChange={(e) => {
              setFilterValues((v) => ({ ...v, [f.key]: e.target.value }));
              setLimit(pageSize);
            }}
          >
            <option value="">{f.label}: all</option>
            {f.opts.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ))}
        {/* Sorting on small screens (desktop uses column headers). */}
        <div className="flex items-center gap-1.5 md:hidden">
          <select
            className="input w-auto"
            aria-label="Sort by"
            value={sort.key}
            onChange={(e) => setSort((s) => ({ ...s, key: e.target.value }))}
          >
            {columns.map((c) => (
              <option key={c.key} value={c.key}>
                Sort: {c.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-ghost px-3"
            aria-label={sort.dir === "asc" ? "Ascending" : "Descending"}
            onClick={() => setSort((s) => ({ ...s, dir: s.dir === "asc" ? "desc" : "asc" }))}
          >
            {sort.dir === "asc" ? "↑" : "↓"}
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500" aria-live="polite">
        {visible.length === rows.length
          ? `${rows.length} ${rows.length === 1 ? "item" : "items"}`
          : `${visible.length} of ${rows.length} ${rows.length === 1 ? "item" : "items"}`}
      </p>

      {visible.length === 0 ? (
        <div className="card px-4 py-10 text-center text-sm text-slate-500">
          {rows.length === 0 ? emptyText : "No items match your search or filters."}
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {columns.map((c) => (
                    <th key={c.key} scope="col" className={cx("px-3 py-2.5 font-medium", c.align === "right" && "text-right")} aria-sort={sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                      <button type="button" className="inline-flex items-center gap-1 hover:text-slate-900" onClick={() => toggleSort(c.key)}>
                        {c.label}
                        <span aria-hidden className={sort.key === c.key ? "text-teal-700" : "text-slate-300"}>
                          {sort.key === c.key ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}
                        </span>
                      </button>
                    </th>
                  ))}
                  {hasActions && <th className="px-3 py-2.5" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((row) => (
                  <tr key={rowKey(row)} className="align-top hover:bg-slate-50">
                    {columns.map((c) => (
                      <td key={c.key} className={cx("px-3 py-2.5", c.align === "right" && "text-right tabular-nums")}>
                        {c.render ? c.render(row) : String(c.value(row))}
                      </td>
                    ))}
                    {hasActions && <td className="px-3 py-2">{actionsFor(row)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-2 md:hidden">
            {shown.map((row) => (
              <li key={rowKey(row)} className="card p-3">
                <div className="font-medium text-slate-900">{primary.render ? primary.render(row) : String(primary.value(row))}</div>
                <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  {columns
                    .filter((c) => c !== primary && !c.desktopOnly)
                    .map((c) => (
                      <div key={c.key} className="contents">
                        <dt className="text-slate-500">{c.label}</dt>
                        <dd className="min-w-0 break-words text-slate-800">{c.render ? c.render(row) : String(c.value(row)) || "–"}</dd>
                      </div>
                    ))}
                </dl>
                {hasActions && <div className="mt-2.5 border-t border-slate-100 pt-2.5">{actionsFor(row)}</div>}
              </li>
            ))}
          </ul>

          {visible.length > shown.length && (
            <div className="text-center">
              <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + pageSize)}>
                Show more ({visible.length - shown.length} left)
              </button>
            </div>
          )}
          {footer && <div className="card px-4 py-3 text-sm">{footer(visible)}</div>}
        </>
      )}
    </div>
  );
}
