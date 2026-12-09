import { useMemo, useState } from "react";
import { PageHeader, Spinner, cx } from "../components/ui";
import { addDays, addMonths, daysInMonth, fmtWeekday, fmtDate, monthKey, monthLabel, today } from "../lib/format";
import { HABITS, HABITS_CORE, HABITS_EXTRA } from "../lib/schema";
import { useData } from "../lib/store";

const idOf = (date: string, habit: string) => `${date}_${habit}`;

export function IbadahPage() {
  const { data, ready, save } = useData();
  const [date, setDate] = useState(today());
  const [error, setError] = useState<string | null>(null);
  const month = monthKey(date);

  const done = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const i of data.ibadah) m.set(i.id, i.done);
    return m;
  }, [data.ibadah]);

  if (!ready) return <Spinner />;

  const toggle = async (d: string, habit: string) => {
    setError(null);
    try {
      await save("ibadah", idOf(d, habit), { date: d, habit, done: !done.get(idOf(d, habit)) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const countFor = (list: readonly string[]) => list.filter((h) => done.get(idOf(date, h))).length;
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);

  const group = (title: string, list: readonly string[]) => (
    <section className="card p-4" aria-label={title}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <span className="text-sm text-slate-500">
          {countFor(list)}/{list.length}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {list.map((h) => {
          const on = done.get(idOf(date, h)) === true;
          return (
            <button
              key={h}
              type="button"
              role="switch"
              aria-checked={on}
              onClick={() => toggle(date, h)}
              className={cx(
                "flex min-h-14 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors",
                on ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
              )}
            >
              <span>{h}</span>
              <span aria-hidden className="text-lg">{on ? "✓" : "○"}</span>
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <>
      <PageHeader title="Ibadah" subtitle="Tap to check off what you did" />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-ghost px-3" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>
          ←
        </button>
        <input type="date" className="input w-auto" aria-label="Date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button type="button" className="btn btn-ghost px-3" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}>
          →
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setDate(today())} disabled={date === today()}>
          Today
        </button>
        <span className="text-sm text-slate-500">
          {fmtWeekday(date)}, {fmtDate(date)}
        </span>
      </div>

      {error && (
        <p role="alert" className="mb-3 text-sm text-red-600">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {group("Daily", HABITS_CORE)}
        {group("Additional", HABITS_EXTRA)}
      </div>

      <section className="card mt-6 p-4" aria-label="Month overview">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-900">{monthLabel(month)}</h2>
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost px-3" aria-label="Previous month" onClick={() => setDate(`${addMonths(month, -1)}-01`)}>
              ←
            </button>
            <button type="button" className="btn btn-ghost px-3" aria-label="Next month" onClick={() => setDate(`${addMonths(month, 1)}-01`)}>
              →
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-white px-2 py-1 text-left font-medium text-slate-500">Habit</th>
                {days.map((d, i) => (
                  <th key={d} className={cx("px-0.5 py-1 text-center font-medium", d === date ? "text-teal-700" : "text-slate-500")}>
                    <button type="button" className="w-6 rounded hover:bg-slate-100" aria-label={`Go to ${fmtDate(d)}`} onClick={() => setDate(d)}>
                      {i + 1}
                    </button>
                  </th>
                ))}
                <th className="px-2 py-1 text-right font-medium text-slate-500">Total</th>
              </tr>
            </thead>
            <tbody>
              {HABITS.map((h) => {
                const total = days.filter((d) => done.get(idOf(d, h))).length;
                return (
                  <tr key={h}>
                    <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-white px-2 py-0.5 text-left font-medium text-slate-700">
                      {h}
                    </th>
                    {days.map((d) => {
                      const on = done.get(idOf(d, h)) === true;
                      return (
                        <td key={d} className="p-0.5 text-center">
                          <button
                            type="button"
                            aria-label={`${h} on ${fmtDate(d)}: ${on ? "done" : "not done"}`}
                            aria-pressed={on}
                            onClick={() => toggle(d, h)}
                            className={cx("h-6 w-6 rounded", on ? "bg-teal-600 text-white" : "bg-slate-100 text-transparent hover:bg-slate-200", d === date && !on && "ring-1 ring-teal-600")}
                          >
                            ✓
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-2 py-0.5 text-right tabular-nums font-medium">{total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
