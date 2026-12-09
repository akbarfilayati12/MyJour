import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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
import { NAV } from "../components/Layout";
import { IconArrowDown, IconArrowUp } from "../components/icons";
import { PageHeader, Progress, Spinner, cx } from "../components/ui";

type Mode = "month" | "year" | "all";

/** Chart palette (matches the CSS tokens; Recharts needs literal colours). */
const C = { accent: "#d6f53c", neg: "#ff6b63", info: "#6fd3ff", warn: "#f6b93b", violet: "#9a8cff", mint: "#7be0a6", grid: "rgba(255,255,255,0.08)", tick: "#939b82" };
const DONUT = [C.accent, C.warn, C.violet, C.info, C.neg, C.mint, "#e08cff", "#cfd5bd"];
const tooltipStyle = { background: "#12160c", border: "1px solid rgba(255,255,255,0.18)", borderRadius: 14, color: "#f3f6ea", fontSize: 12 };
const axisTick = { fontSize: 12, fill: C.tick };

function Card({ title, to, children, className }: { title: string; to?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cx("card p-5", className)} aria-label={title}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-fg">{title}</h2>
        {to && (
          <Link to={to} className="inline-flex items-center gap-0.5 rounded-full text-sm font-semibold text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60">
            View all
            <span aria-hidden>→</span>
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="card flex items-center justify-between gap-3 px-4 py-3 sm:block sm:p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={cx("text-lg font-bold tabular-nums sm:mt-1.5 sm:truncate md:text-xl", tone ?? "text-fg")}>{value}</p>
    </div>
  );
}

function KV({ label, value, stacked }: { label: string; value: ReactNode; stacked?: boolean }) {
  if (stacked) {
    return (
      <div className="tile px-3 py-2.5">
        <p className="text-xs text-muted">{label}</p>
        <p className="text-lg font-bold tabular-nums text-fg">{value}</p>
      </div>
    );
  }
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-sm">
      <span className="text-muted">{label}</span>
      <span className="font-semibold tabular-nums text-fg">{value}</span>
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <p className="py-4 text-center text-sm text-muted">{text}</p>;

const SUB = "text-xs font-semibold uppercase tracking-wider text-muted";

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

  const recent = [...data.finance].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 5);
  const captions: Record<string, string> = {
    "/daily": `${s.daily.logged} logged`,
    "/ibadah": s.ibadah.days === 0 ? "–" : `${fmtPct(s.ibadah.prayerPct)} prayers`,
    "/monthly": s.targets.total ? `${s.targets.done}/${s.targets.total} done` : "No targets",
    "/finance": `${data.finance.length} entries`,
    "/book": `${s.book.finished} finished`,
    "/wishlist": `${s.wish.pendingCount} pending`,
    "/task": `${s.task.open} open`,
  };
  const quick = NAV.filter((n) => n.to in captions);
  const categories = s.fin.byCategory.slice(0, 8);

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-full border border-line-strong bg-white/[0.04] p-1" role="group" aria-label="Period type">
        {(["month", "year", "all"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={cx(
              "min-h-9 rounded-full px-4 text-sm font-semibold capitalize transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
              mode === m ? "bg-accent text-accent-ink" : "text-fg-soft hover:bg-white/10",
            )}
          >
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
        <div className="card mb-5 border-accent/30 bg-accent-soft p-5 text-sm text-fg-soft">
          <p className="font-bold text-fg">Welcome! Nothing is recorded yet.</p>
          <p className="mt-1">
            Start with <Link className="font-semibold text-accent underline" to="/finance">a transaction</Link>, <Link className="font-semibold text-accent underline" to="/ibadah">today's ibadah</Link> or{" "}
            <Link className="font-semibold text-accent underline" to="/daily">a daily entry</Link>. This page fills itself in as you add data.
          </p>
        </div>
      )}

      {/* Hero: the headline number, like a portfolio snapshot */}
      <section className="card relative overflow-hidden px-5 pb-5 pt-7 text-center" aria-label="Summary">
        <p className="text-sm text-muted">Net (income − outcome)</p>
        <p className={cx("mt-2 truncate text-4xl font-bold tabular-nums tracking-tight md:text-5xl", s.fin.net < 0 ? "text-neg" : "text-fg")}>{fmtMoney(s.fin.net)}</p>
        <div className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-3">
          <Link to="/ibadah" className="btn btn-ghost">
            Log ibadah
          </Link>
          <Link to="/finance" className="btn btn-primary">
            Add transaction
          </Link>
        </div>
      </section>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Stat label="Income" value={fmtMoney(s.fin.income)} tone="text-pos" />
        <Stat label="Outcome" value={fmtMoney(s.fin.outcome)} tone="text-neg" />
        <Stat label="Saved" value={fmtMoney(s.fin.saving)} tone="text-info" />
      </div>

      <h2 className="mb-3 mt-7 text-base font-bold text-fg">Quick Access</h2>
      <nav aria-label="Quick access" className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:grid md:grid-cols-7 md:overflow-visible md:px-0">
        {quick.map(({ to, label, Icon }) => (
          <Link
            key={to}
            to={to}
            className="card flex h-32 w-28 shrink-0 snap-start flex-col justify-between p-3.5 transition-colors hover:border-accent/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 md:w-auto"
          >
            <span aria-hidden className="grid size-10 place-items-center rounded-xl border border-line bg-white/[0.06] text-xl text-accent">
              <Icon />
            </span>
            <span>
              <span className="block text-sm font-bold text-fg">{label}</span>
              <span className="block text-xs text-muted">{captions[to]}</span>
            </span>
          </Link>
        ))}
      </nav>

      <div className="mt-7 grid gap-4 lg:grid-cols-2">
        <Card title="Recent transactions" to="/finance">
          {recent.length === 0 ? (
            <Empty text="No transactions yet." />
          ) : (
            <ul className="space-y-2.5">
              {recent.map((t) => {
                const sign = t.type === "income" ? "+" : t.type === "outcome" ? "−" : "";
                const color = t.type === "income" ? "text-pos" : t.type === "outcome" ? "text-neg" : "text-info";
                const dot = t.type === "income" ? "bg-pos" : t.type === "outcome" ? "bg-neg" : "bg-info";
                const Dir = t.type === "outcome" ? IconArrowDown : IconArrowUp;
                return (
                  <li key={t.id} className="tile flex items-center gap-3 px-3 py-2.5">
                    <span aria-hidden className={cx("grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-white/[0.06] text-lg", color)}>
                      <Dir />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-fg">{t.category}</span>
                      <span className="block truncate text-xs text-muted">
                        {fmtDate(t.date)}
                        {t.platform ? ` · ${t.platform}` : ""}
                      </span>
                    </span>
                    <span className={cx("flex shrink-0 items-center gap-2 text-sm font-bold tabular-nums", color)}>
                      <span aria-hidden className={cx("size-1.5 rounded-full", dot)} />
                      {sign}
                      {fmtMoney(t.amount)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Outcome by category" to="/finance">
          {categories.length === 0 ? (
            <Empty text="No outcome in this period." />
          ) : (
            <div className="flex flex-col items-center gap-5 sm:flex-row">
              <div className="size-44 shrink-0" role="img" aria-label="Donut chart of outcome by category">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categories} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={categories.length > 1 ? 3 : 0} cornerRadius={6} stroke="none">
                      {categories.map((c, i) => (
                        <Cell key={c.name} fill={DONUT[i % DONUT.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => fmtMoney(Number(v))} contentStyle={tooltipStyle} itemStyle={{ color: "#f3f6ea" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="w-full min-w-0 flex-1 space-y-2">
                {categories.map((c, i) => (
                  <li key={c.name} className="flex items-center gap-2.5 text-sm">
                    <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: DONUT[i % DONUT.length] }} />
                    <span className="min-w-0 flex-1 truncate text-fg">{c.name}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {fmtMoney(c.value)} · {fmtPct(c.value / s.fin.outcome)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {s.fin.byPlatform.length > 0 && (
            <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
              By platform: {s.fin.byPlatform.slice(0, 4).map((p) => `${p.name} ${fmtCompact(p.value)}`).join(" · ")}
            </p>
          )}
        </Card>

        <Card title={`Cash flow ${chartYear}`} to="/finance" className="lg:col-span-2">
          <div className="h-64" role="img" aria-label={`Bar chart of income, outcome and savings per month in ${chartYear}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={s.byMonth} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={axisTick} axisLine={{ stroke: C.grid }} tickLine={false} />
                <YAxis tickFormatter={(v) => fmtCompact(Number(v))} tick={axisTick} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => fmtMoney(Number(v))} contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                <Legend wrapperStyle={{ color: C.tick, fontSize: 12 }} />
                <Bar dataKey="income" name="Income" fill={C.accent} radius={[6, 6, 0, 0]} />
                <Bar dataKey="outcome" name="Outcome" fill={C.neg} radius={[6, 6, 0, 0]} />
                <Bar dataKey="saving" name="Saving" fill={C.info} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Ibadah" to="/ibadah">
          {s.ibadah.days === 0 ? (
            <Empty text="This period has not started yet." />
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-3">
                <KV stacked label="5 daily prayers" value={fmtPct(s.ibadah.prayerPct)} />
                <KV stacked label="Perfect-day streak" value={`${s.ibadah.streak} day${s.ibadah.streak === 1 ? "" : "s"}`} />
              </div>
              <ul className="space-y-3">
                {s.ibadah.perHabit.map((h) => (
                  <li key={h.habit}>
                    <div className="mb-1.5 flex justify-between text-sm">
                      <span className="text-fg">{h.habit}</span>
                      <span className="tabular-nums text-muted">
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
              <div className="mb-3 grid grid-cols-2 gap-3">
                <KV stacked label="Days logged" value={s.daily.logged} />
                <KV stacked label="Productive share" value={fmtPct(s.daily.productiveShare)} />
              </div>
              <div className="h-48" role="img" aria-label="Bar chart of time slots per pillar">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={s.daily.byPillar} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <CartesianGrid stroke={C.grid} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ ...axisTick, fontSize: 11 }} axisLine={{ stroke: C.grid }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                    <Bar dataKey="value" name="Slots" fill={C.accent} radius={[6, 6, 0, 0]} />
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
          <h3 className={cx("mt-4", SUB)}>Currently reading</h3>
          {s.book.reading.length === 0 ? (
            <p className="py-2 text-sm text-muted">Nothing in progress.</p>
          ) : (
            <ul className="mt-1.5 space-y-1.5 text-sm">
              {s.book.reading.slice(0, 4).map((b) => (
                <li key={b.id} className="truncate text-fg">
                  {b.title} <span className="text-muted">· since {fmtDate(b.startDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Wishlist" to="/wishlist">
          <KV label="Pending items" value={s.wish.pendingCount} />
          <KV label="Pending total" value={fmtMoney(s.wish.pendingTotal)} />
          {s.wish.unpriced > 0 && <p className="text-xs text-muted">{s.wish.unpriced} item(s) have no price yet.</p>}
          <KV label={`Bought (${periodLabel})`} value={`${s.wish.boughtCount} · ${fmtMoney(s.wish.boughtSpent)}`} />
        </Card>

        <Card title="Tasks" to="/task">
          <div className="grid grid-cols-3 gap-2">
            <KV stacked label="Open" value={s.task.open} />
            <KV stacked label="Overdue" value={<span className={s.task.overdue.length ? "text-neg" : ""}>{s.task.overdue.length}</span>} />
            <KV stacked label="Done" value={s.task.done} />
          </div>
          <h3 className={cx("mt-4", SUB)}>Due in the next 7 days</h3>
          {s.task.upcoming.length === 0 ? (
            <p className="py-2 text-sm text-muted">Nothing due soon.</p>
          ) : (
            <ul className="mt-1.5 space-y-1.5 text-sm">
              {s.task.upcoming.slice(0, 5).map((t) => (
                <li key={t.id} className="flex justify-between gap-3">
                  <span className="truncate text-fg">{t.title}</span>
                  <span className="shrink-0 text-muted">{fmtDate(t.due)}</span>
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
              <ul className="mt-4 space-y-1.5 text-sm">
                {s.targets.targets.map((t, i) => (
                  <li key={i} className={t.done ? "text-muted line-through" : "text-fg"}>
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
