import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { crossFieldErrors, inputSchemas, type CollectionName, type Draft, type Entity } from "../lib/schema";
import { useData } from "../lib/store";
import { DataList, type Column, type ListFilter } from "./DataList";
import { FieldInput, type FieldDef } from "./FormFields";
import { Modal, PageHeader, Spinner } from "./ui";

interface Props<K extends CollectionName> {
  collection: K;
  title: string;
  /** Singular noun used in labels, e.g. "transaction". */
  singular: string;
  subtitle?: string;
  fields: FieldDef[];
  columns: Column<Entity<K>>[];
  filters?: ListFilter<Entity<K>>[];
  searchText: (row: Entity<K>) => string;
  defaultSort: { key: string; dir: "asc" | "desc" };
  makeDraft: () => Draft<K>;
  /** Deterministic document id (e.g. the date for a daily entry). Prevents duplicates. */
  idFor?: (draft: Draft<K>) => string;
  idErrorField?: string;
  rowActions?: (row: Entity<K>, save: (patch: Partial<Draft<K>>) => Promise<void>) => ReactNode;
  footer?: (visible: Entity<K>[]) => ReactNode;
  headerExtra?: ReactNode;
  emptyText?: string;
}

type DraftState = Record<string, unknown>;

export function EntityPage<K extends CollectionName>(p: Props<K>) {
  const { data, ready, save, remove } = useData();
  const rows = data[p.collection] as Entity<K>[];
  const [editing, setEditing] = useState<{ id: string | null; draft: DraftState } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const suggestions = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const f of p.fields) {
      if (f.type !== "suggest" || !f.suggestFrom) continue;
      const fn = f.suggestFrom as (r: Entity<K>) => string;
      const presets = (f.options ?? []).map((o) => (typeof o === "string" ? o : o.value));
      out[f.key] = [...new Set([...presets, ...rows.map(fn).map((s) => s.trim())].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    }
    return out;
  }, [p.fields, rows]);

  const toDraft = (row: Entity<K>): DraftState => {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = row as Entity<K> & { id: string; createdAt: number; updatedAt: number };
    return structuredClone(rest) as DraftState;
  };

  const openNew = () => {
    setErrors({});
    setFailure(null);
    setEditing({ id: null, draft: structuredClone(p.makeDraft()) as DraftState });
  };
  const openEdit = (row: Entity<K>) => {
    setErrors({});
    setFailure(null);
    setEditing({ id: row.id, draft: toDraft(row) });
  };
  const close = () => setEditing(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const parsed = inputSchemas[p.collection].safeParse(editing.draft);
    const errs: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "_");
        errs[key] ??= issue.message;
      }
    } else {
      Object.assign(errs, crossFieldErrors(p.collection, parsed.data as Draft<K>));
      if (p.idFor && editing.id === null) {
        const id = p.idFor(parsed.data as Draft<K>);
        if (rows.some((r) => r.id === id)) {
          errs[p.idErrorField ?? "date"] = `A ${p.singular} for this ${p.idErrorField === "month" ? "month" : "date"} already exists. Edit it instead.`;
        }
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length || !parsed.success) return;

    setSaving(true);
    setFailure(null);
    try {
      const data = parsed.data as Draft<K>;
      await save(p.collection, editing.id ?? (p.idFor ? p.idFor(data) : null), data);
      close();
    } catch (err) {
      setFailure((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (row: Entity<K>) => {
    if (!window.confirm(`Delete this ${p.singular}? This cannot be undone.`)) return;
    try {
      await remove(p.collection, row.id);
    } catch (err) {
      window.alert(`Could not delete: ${(err as Error).message}`);
    }
  };

  const patchRow = (row: Entity<K>) => async (patch: Partial<Draft<K>>) => {
    await save(p.collection, row.id, { ...(toDraft(row) as Draft<K>), ...patch });
  };

  if (!ready) return <Spinner />;

  const draft = editing?.draft ?? {};
  return (
    <>
      <PageHeader
        title={p.title}
        subtitle={p.subtitle}
        actions={
          <>
            {p.headerExtra}
            <button type="button" className="btn btn-primary" onClick={openNew}>
              + Add {p.singular}
            </button>
          </>
        }
      />
      <DataList
        rows={rows}
        columns={p.columns}
        rowKey={(r) => r.id}
        searchText={p.searchText}
        defaultSort={p.defaultSort}
        filters={p.filters}
        onEdit={openEdit}
        onDelete={onDelete}
        rowActions={p.rowActions ? (r) => p.rowActions!(r, patchRow(r)) : undefined}
        footer={p.footer}
        emptyText={p.emptyText ?? `No ${p.singular} entries yet. Add your first one.`}
      />

      {editing && (
        <Modal
          title={`${editing.id ? "Edit" : "Add"} ${p.singular}`}
          onClose={close}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={close}>
                Cancel
              </button>
              <button type="submit" form="entity-form" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </button>
            </>
          }
        >
          <form id="entity-form" onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {p.fields
              .filter((f) => !f.showIf || f.showIf(draft))
              .map((f) => (
                <div key={f.key} className={f.full || f.type === "textarea" || f.type === "targets" || f.type === "slots" ? "md:col-span-2" : undefined}>
                  <FieldInput
                    field={f}
                    value={draft[f.key]}
                    error={errors[f.key]}
                    suggestions={suggestions[f.key]}
                    disabled={Boolean(f.lockWhenEditing && editing.id)}
                    onChange={(v) => setEditing((s) => (s ? { ...s, draft: { ...s.draft, [f.key]: v } } : s))}
                  />
                </div>
              ))}
            {(failure || errors._) && (
              <p role="alert" className="text-sm text-red-600 md:col-span-2">
                {failure ?? errors._}
              </p>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}
