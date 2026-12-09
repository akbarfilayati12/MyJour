import { useId } from "react";
import { PILLARS, TIME_SLOTS, type Slot } from "../lib/schema";
import { cx } from "./ui";

export type Option = string | { value: string; label: string };

export interface FieldDef {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "month" | "select" | "checkbox" | "rating" | "suggest" | "targets" | "slots";
  options?: Option[];
  /** For "suggest": derive suggestions from existing rows (free text + datalist). */
  suggestFrom?: (row: never) => string;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  full?: boolean;
  lockWhenEditing?: boolean;
  showIf?: (draft: Record<string, unknown>) => boolean;
}

interface Props {
  field: FieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
  error?: string;
  suggestions?: string[];
  disabled?: boolean;
}

const optValue = (o: Option) => (typeof o === "string" ? o : o.value);
const optLabel = (o: Option) => (typeof o === "string" ? o : o.label);

export function FieldInput({ field, value, onChange, error, suggestions = [], disabled }: Props) {
  const uid = useId();
  const errId = `${uid}-err`;
  const common = {
    id: uid,
    disabled,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? errId : undefined,
    className: cx("input", error && "input-error"),
  };

  let control;
  switch (field.type) {
    case "textarea":
      control = <textarea {...common} rows={4} value={String(value ?? "")} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "number":
      control = (
        <input
          {...common}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={value === null || value === undefined ? "" : String(value)}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        />
      );
      break;
    case "date":
      control = <input {...common} type="date" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "month":
      control = <input {...common} type="month" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "select":
      control = (
        <select {...common} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
          {!field.required && <option value="">–</option>}
          {(field.options ?? []).map((o) => (
            <option key={optValue(o)} value={optValue(o)}>
              {optLabel(o)}
            </option>
          ))}
        </select>
      );
      break;
    case "suggest": {
      const listId = `${uid}-list`;
      control = (
        <>
          <input {...common} list={listId} value={String(value ?? "")} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
          <datalist id={listId}>
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </>
      );
      break;
    }
    case "checkbox":
      return (
        <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-teal-700" checked={Boolean(value)} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
          <span className="font-medium text-slate-700">{field.label}</span>
        </label>
      );
    case "rating": {
      const n = Number(value ?? 0);
      control = (
        <div className="flex items-center gap-1" role="radiogroup" aria-label={field.label}>
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={n === i}
              aria-label={`${i} star${i > 1 ? "s" : ""}`}
              className={cx("h-10 w-10 rounded-lg text-2xl leading-none", i <= n ? "text-amber-500" : "text-slate-300", "hover:bg-slate-100")}
              onClick={() => onChange(n === i ? 0 : i)}
            >
              ★
            </button>
          ))}
          <span className="ml-1 text-xs text-slate-500">{n ? `${n}/5` : "Not rated"}</span>
        </div>
      );
      break;
    }
    case "targets": {
      const list = (Array.isArray(value) ? value : []) as Array<{ text: string; done: boolean }>;
      const set = (i: number, patch: Partial<{ text: string; done: boolean }>) => onChange(list.map((t, j) => (j === i ? { ...t, ...patch } : t)));
      control = (
        <div className="space-y-2">
          {list.map((t, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-teal-700" checked={t.done} aria-label={`Target ${i + 1} done`} onChange={(e) => set(i, { done: e.target.checked })} />
              <input className="input" value={t.text} placeholder={`Target ${i + 1}`} aria-label={`Target ${i + 1}`} onChange={(e) => set(i, { text: e.target.value })} />
              <button type="button" className="btn btn-ghost min-h-10 px-2.5" aria-label={`Remove target ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}>
                ✕
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost" onClick={() => onChange([...list, { text: "", done: false }])}>
            + Add target
          </button>
        </div>
      );
      break;
    }
    case "slots": {
      const list = (Array.isArray(value) ? value : []) as Slot[];
      const set = (i: number, patch: Partial<Slot>) => onChange(list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
      control = (
        <div className="space-y-2">
          {TIME_SLOTS.map((label, i) => (
            <div key={label} className="grid grid-cols-[5.5rem_1fr] items-center gap-2 md:grid-cols-[6rem_9rem_1fr]">
              <span className="text-xs font-medium text-slate-500">{label}</span>
              <select className="input" aria-label={`${field.label} ${label} pillar`} value={list[i]?.pillar ?? ""} onChange={(e) => set(i, { pillar: e.target.value as Slot["pillar"] })}>
                <option value="">Pillar…</option>
                {PILLARS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <input className="input col-span-2 md:col-span-1" aria-label={`${field.label} ${label} activity`} placeholder="Activity" value={list[i]?.activity ?? ""} onChange={(e) => set(i, { activity: e.target.value })} />
            </div>
          ))}
        </div>
      );
      break;
    }
    default:
      control = <input {...common} type="text" value={String(value ?? "")} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />;
  }

  const isGroup = field.type === "targets" || field.type === "slots" || field.type === "rating";
  const Wrapper = isGroup ? "div" : "label";
  return (
    <Wrapper htmlFor={isGroup ? undefined : uid} className="block space-y-1">
      <span className="text-sm font-medium text-slate-700">
        {field.label}
        {field.required && <span className="text-red-600"> *</span>}
      </span>
      {control}
      {field.hint && !error && <span className="block text-xs text-slate-500">{field.hint}</span>}
      {error && (
        <span id={errId} role="alert" className="block text-xs text-red-600">
          {error}
        </span>
      )}
    </Wrapper>
  );
}
