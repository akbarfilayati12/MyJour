import { useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { cx } from "./ui";

const NAV = [
  { to: "/", label: "Dashboard", icon: "📊", end: true },
  { to: "/daily", label: "Daily", icon: "🗓️" },
  { to: "/ibadah", label: "Ibadah", icon: "🕌" },
  { to: "/monthly", label: "Monthly", icon: "🎯" },
  { to: "/finance", label: "Finance", icon: "💰" },
  { to: "/book", label: "Books", icon: "📚" },
  { to: "/wishlist", label: "Wishlist", icon: "🛍️" },
  { to: "/task", label: "Tasks", icon: "✅" },
  { to: "/settings", label: "Settings", icon: "⚙️" },
] as const;
const PRIMARY = ["/", "/daily", "/finance", "/ibadah"];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
    isActive ? "bg-teal-50 text-teal-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  );

export function Layout({ children }: { children: ReactNode }) {
  const { mode } = useAuth();
  const [more, setMore] = useState(false);

  return (
    <div className="min-h-dvh md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white md:block">
        <div className="sticky top-0 flex h-dvh flex-col gap-1 p-4">
          <div className="mb-4 flex items-center gap-2 px-2 text-lg font-bold text-teal-800">
            <span aria-hidden>📓</span> MyJour
          </div>
          <nav aria-label="Main" className="flex flex-col gap-1">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={"end" in n} className={linkClass}>
                <span aria-hidden>{n.icon}</span>
                {n.label}
              </NavLink>
            ))}
          </nav>
          {mode === "local" && <p className="mt-auto rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Local mode: data stays in this browser.</p>}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {mode === "local" && (
          <div className="bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900 md:hidden">Local mode: data stays in this browser</div>
        )}
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 md:px-8 md:pb-10 md:pt-8">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="grid grid-cols-5">
          {NAV.filter((n) => PRIMARY.includes(n.to)).map((n) => (
            <li key={n.to}>
              <NavLink to={n.to} end={"end" in n} onClick={() => setMore(false)} className={({ isActive }) => cx("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", isActive ? "text-teal-700" : "text-slate-500")}>
                <span aria-hidden className="text-xl leading-none">{n.icon}</span>
                {n.label}
              </NavLink>
            </li>
          ))}
          <li>
            <button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className={cx("flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium", more ? "text-teal-700" : "text-slate-500")}>
              <span aria-hidden className="text-xl leading-none">⋯</span>
              More
            </button>
          </li>
        </ul>
        {more && (
          <ul className="absolute bottom-full right-2 mb-2 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
            {NAV.filter((n) => !PRIMARY.includes(n.to)).map((n) => (
              <li key={n.to}>
                <NavLink to={n.to} className={linkClass} onClick={() => setMore(false)}>
                  <span aria-hidden>{n.icon}</span>
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </div>
  );
}
