import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ALL_TIME,
  bookSummary,
  dailySummary,
  financeByMonth,
  financeSummary,
  ibadahSummary,
  monthPeriod,
  monthlyTargets,
  taskSummary,
  wishlistSummary,
  yearPeriod,
  type Period,
} from "../lib/aggregate";
import { fmtCompact, fmtDate, fmtMoney, fmtNum, fmtPct, monthKey, monthLabel, today } from "../lib/format";
import { useData } from "../lib/store";
import { PageHeader, Progress, Spinner, cx } from "../components/ui";

type Mode = "month" | "year" | "all";

function Card({ title, to, children, className }: { title: string; to?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cx("card p-4", className)} aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {to && (
          <Link to={to} className="text-sm font-medium text-teal-700 hover:underline">
            View all →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, tone, sub }: { label: string; value: string; tone?: string; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={cx("mt-1 truncate text-xl font-semibold tabular-nums md:text-2xl", tone ?? "text-slate-900")}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function KV({ label, value, stacked }: { label: string; value: ReactNode; stacked?: boolean }) {
  if (stacked) {
    return (
      <div className="rounded-lg bg-slate-50 px-3 py-2">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-lg font-semibold tabular-nums text-slate-900">{value}</p>
      </div>
    );
  }
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium tabular-nums text-slate-900">{value}</span>
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <p className="py-4 text-center text-sm text-slate-500">{text}</p>;

export function DashboardPage() {
  const { data, ready } = useData();
  const now = today();
  const [mode, setMode] = useState<Mode>("month");
  const [month, setMonth] = useState(monthKey(now));
  const [year, setYear] = useState(Number(now.slice(0, 4)));

  const period: Period = mode === "month" ? monthPeriod(month) : mode === "year" ? yearPeriod(year) : ALL_TIME;
  const chartYear = mode === "month" ? Number(month.slice(0, 4)) : mode === "year" ? year : Number(now.slice(0, 4));
  const focusMonth = mode === "month" ? month : monthKey(now);

  const s = useMemo(
    () => ({
      fin: financeSummary(data.finance, period),
      byMonth: financeByMonth(data.finance, chartYear),
      ibadah: ibadahSummary(data.ibadah, period, now),
      daily: dailySummary(data.daily, period),
      book: bookSummary(data.book, period),
      wish: wishlistSummary(data.wishlist, period),
      task: taskSummary(data.task, now),
      targets: monthlyTargets(data.monthly, focusMonth),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, mode, month, year, chartYear, focusMonth, now],
  );

  if (!ready) return <Spinner />;

  const total = Object.values(data).reduce((n, rows) => n + rows.length, 0);
  const periodLabel = mode === "month" ? monthLabel(month) : mode === "year" ? String(year) : "All time";
  const years = [...new Set([Number(now.slice(0, 4)), year, ...data.finance.map((f) => Number(f.date.slice(0, 4)))])].sort((a, b) => b - a);

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex overflow-hidden rounded-lg border border-slate-300" role="group" aria-label="Period type">
        {(["month", "year", "all"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cx("min-h-10 px-3 text-sm font-medium capitalize", mode === m ? "bg-teal-700 text-white" : "bg-white text-slate-700 hover:bg-slate-100")}>
            {m === "all" ? "All time" : m}
          </button>
        ))}
      </div>
      {mode === "month" && <input type="month" className="input w-auto" aria-label="Month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />}
      {mode === "year" && (
        <select className="input w-auto" aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      )}
    </div>
  );

  return (
    <>
      <PageHeader title="Dashboard" subtitle={periodLabel} actions={controls} />

      {total === 0 && (
        <div className="card mb-4 border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
          <p className="font-medium">Welcome! Nothing is recorded yet.</p>
          <p className="mt-1">
            Start with <Link className="font-medium underline" to="/finance">a transaction</Link>, <Link className="font-medium underline" to="/ibadah">today's ibadah</Link> or{" "}
            <Link className="font-medium underline" to="/daily">a daily entry</Link>. This page fills itself in as you add data.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Income" value={fmtMoney(s.fin.income)} tone="text-emerald-700" />
        <Stat label="Outcome" value={fmtMoney(s.fin.outcome)} tone="text-rose-700" />
        <Stat label="Net (income − outcome)" value={fmtMoney(s.fin.net)} tone={s.fin.net < 0 ? "text-rose-700" : "text-slate-900"} />
        <Stat label="Saved" value={fmtMoney(s.fin.saving)} tone="text-sky-700" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title={`Cash flow ${chartYear}`} to="/finance">
          <div className="h-64" role="img" aria-label={`Bar chart of income, outcome and savings per month in ${chartYear}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={s.byMonth} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => fmtCompact(Number(v))} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => fmtMoney(Number(v))} />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#059669" radius={[3, 3, 0, 0]} />
                <Bar dataKey="outcome" name="Outcome" fill="#e11d48" radius={[3, 3, 0, 0]} />
                <Bar dataKey="saving" name="Saving" fill="#0284c7" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Outcome by category" to="/finance">
          {s.fin.byCategory.length === 0 ? (
            <Empty text="No outcome in this period." />
          ) : (
            <ul className="space-y-2.5">
              {s.fin.byCategory.slice(0, 8).map((c) => (
                <li key={c.name}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{c.name}</span>
                    <span className="tabular-nums text-slate-600">
                      {fmtMoney(c.value)} · {fmtPct(c.value / s.fin.outcome)}
                    </span>
                  </div>
                  <Progress value={c.value / s.fin.byCategory[0].value} tone="rose" />
                </li>
              ))}
            </ul>
          )}
          {s.fin.byPlatform.length > 0 && (
            <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
              By platform: {s.fin.byPlatform.slice(0, 4).map((p) => `${p.name} ${fmtCompact(p.value)}`).join(" · ")}
            </p>
          )}
        </Card>

        <Card title="Ibadah" to="/ibadah">
          {s.ibadah.days === 0 ? (
            <Empty text="This period has not started yet." />
          ) : (
            <>
              <div className="mb-3 grid grid-cols-2 gap-3">
                <KV stacked label="5 daily prayers" value={fmtPct(s.ibadah.prayerPct)} />
                <KV stacked label="Perfect-day streak" value={`${s.ibadah.streak} day${s.ibadah.streak === 1 ? "" : "s"}`} />
              </div>
              <ul className="space-y-2">
                {s.ibadah.perHabit.map((h) => (
                  <li key={h.habit}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>{h.habit}</span>
                      <span className="tabular-nums text-slate-600">
                        {h.done}/{h.days} · {fmtPct(h.pct)}
                      </span>
                    </div>
                    <Progress value={h.pct} tone={h.pct >= 0.8 ? "teal" : h.pct >= 0.5 ? "amber" : "rose"} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card title="Daily reality" to="/daily">
          {s.daily.slots === 0 ? (
            <Empty text="No daily entries with pillars in this period." />
          ) : (
            <>
              <div className="mb-2 grid grid-cols-2 gap-3">
                <KV stacked label="Days logged" value={s.daily.logged} />
                <KV stacked label="Productive share" value={fmtPct(s.daily.productiveShare)} />
              </div>
              <div className="h-48" role="img" aria-label="Bar chart of time slots per pillar">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={s.daily.byPillar} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Slots" fill="#0f766e" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </Card>

        <Card title="Books" to="/book">
          <div className="grid grid-cols-3 gap-2">
            <KV stacked label="Finished" value={s.book.finished} />
            <KV stacked label="Pages" value={fmtNum(s.book.pages)} />
            <KV stacked label="Avg ★" value={s.book.avgRating ? s.book.avgRating.toFixed(1) : "–"} />
          </div>
          <h3 className="mt-3 text-xs font-medium uppercase tracking-wide text-slate-500">Currently reading</h3>
          {s.book.reading.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">Nothing in progress.</p>
          ) : (
            <ul className="mt-1 space-y-1 text-sm">
              {s.book.reading.slice(0, 4).map((b) => (
                <li key={b.id} className="truncate">
                  {b.title} <span className="text-slate-500">· since {fmtDate(b.startDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Wishlist" to="/wishlist">
          <KV label="Pending items" value={s.wish.pendingCount} />
          <KV label="Pending total" value={fmtMoney(s.wish.pendingTotal)} />
          {s.wish.unpriced > 0 && <p className="text-xs text-slate-500">{s.wish.unpriced} item(s) have no price yet.</p>}
          <KV label={`Bought (${periodLabel})`} value={`${s.wish.boughtCount} · ${fmtMoney(s.wish.boughtSpent)}`} />
        </Card>

        <Card title="Tasks" to="/task">
          <div className="grid grid-cols-3 gap-2">
            <KV stacked label="Open" value={s.task.open} />
            <KV stacked label="Overdue" value={<span className={s.task.overdue.length ? "text-red-600" : ""}>{s.task.overdue.length}</span>} />
            <KV stacked label="Done" value={s.task.done} />
          </div>
          <h3 className="mt-3 text-xs font-medium uppercase tracking-wide text-slate-500">Due in the next 7 days</h3>
          {s.task.upcoming.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">Nothing due soon.</p>
          ) : (
            <ul className="mt-1 space-y-1 text-sm">
              {s.task.upcoming.slice(0, 5).map((t) => (
                <li key={t.id} className="flex justify-between gap-3">
                  <span className="truncate">{t.title}</span>
                  <span className="shrink-0 text-slate-500">{fmtDate(t.due)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={`Targets · ${monthLabel(focusMonth)}`} to="/monthly">
          {s.targets.total === 0 ? (
            <Empty text="No targets set for this month." />
          ) : (
            <>
              <KV label="Completed" value={`${s.targets.done}/${s.targets.total}`} />
              <Progress value={s.targets.done / s.targets.total} />
              <ul className="mt-3 space-y-1 text-sm">
                {s.targets.targets.map((t, i) => (
                  <li key={i} className={t.done ? "text-slate-400 line-through" : ""}>
                    {t.done ? "✓" : "○"} {t.text}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
