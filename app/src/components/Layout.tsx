import { useState, type ComponentType, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import {
  IconBag,
  IconBook,
  IconCheck,
  IconDaily,
  IconDashboard,
  IconIbadah,
  IconMore,
  IconSettings,
  IconTarget,
  IconWallet,
} from "./icons";
import { cx } from "./ui";

type IconType = ComponentType<{ className?: string }>;

export const NAV: ReadonlyArray<{ to: string; label: string; Icon: IconType; end?: true }> = [
  { to: "/", label: "Dashboard", Icon: IconDashboard, end: true },
  { to: "/daily", label: "Daily", Icon: IconDaily },
  { to: "/ibadah", label: "Ibadah", Icon: IconIbadah },
  { to: "/monthly", label: "Monthly", Icon: IconTarget },
  { to: "/finance", label: "Finance", Icon: IconWallet },
  { to: "/book", label: "Books", Icon: IconBook },
  { to: "/wishlist", label: "Wishlist", Icon: IconBag },
  { to: "/task", label: "Tasks", Icon: IconCheck },
  { to: "/settings", label: "Settings", Icon: IconSettings },
];
const PRIMARY = ["/", "/daily", "/finance", "/ibadah"];

const sideLink = ({ isActive }: { isActive: boolean }) =>
  cx(
    "flex min-h-11 items-center gap-3 rounded-full px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
    isActive ? "bg-accent text-accent-ink" : "text-fg-soft hover:bg-white/[0.07] hover:text-fg",
  );

/** Round avatar: a decorative monogram (no personal data is rendered). */
function Avatar({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cx("grid size-11 shrink-0 place-items-center rounded-full border border-line-strong bg-gradient-to-br from-accent/30 to-white/5 text-base font-bold text-accent", className)}>
      MJ
    </span>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { mode } = useAuth();
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  const onMoreRoute = !PRIMARY.includes(pathname) && NAV.some((n) => n.to === pathname);

  return (
    <div className="min-h-dvh md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-line bg-black/25 backdrop-blur md:block">
        <div className="sticky top-0 flex h-dvh flex-col gap-1 p-5">
          <div className="mb-6 flex items-center gap-3 px-1">
            <Avatar />
            <div className="leading-tight">
              <p className="text-base font-bold text-fg">MyJour</p>
              <p className="text-xs text-muted">Personal journal</p>
            </div>
          </div>
          <nav aria-label="Main" className="flex flex-col gap-1.5">
            {NAV.map(({ to, label, Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={sideLink}>
                <Icon className="text-xl" />
                {label}
              </NavLink>
            ))}
          </nav>
          {mode === "local" && <p className="mt-auto rounded-2xl border border-warn/30 bg-warn/10 p-3 text-xs text-warn">Local mode: data stays in this browser.</p>}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {mode === "local" && (
          <div className="border-b border-warn/20 bg-warn/10 px-4 py-1.5 text-center text-xs text-warn md:hidden">Local mode: data stays in this browser</div>
        )}
        {/* Mobile top bar */}
        <header className="flex items-center justify-between px-4 pt-4 md:hidden">
          <div className="flex items-center gap-3">
            <Avatar />
            <div className="leading-tight">
              <p className="text-sm font-semibold text-fg">MyJour</p>
              <p className="text-xs text-muted">Personal journal</p>
            </div>
          </div>
          <Link to="/settings" className="icon-btn" aria-label="Open settings">
            <IconSettings className="text-xl" />
          </Link>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-5 md:px-8 md:pb-10 md:pt-8">{children}</main>
      </div>

      {/* Mobile bottom navigation: floating pill, the active item expands into a lime pill */}
      <nav aria-label="Main" className="fixed inset-x-3 bottom-3 z-40 mb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="flex items-center justify-between gap-1 rounded-full border border-line-strong bg-surface/90 p-1.5 shadow-[0_10px_30px_rgb(0_0_0/0.5)] backdrop-blur-xl">
          {NAV.filter((n) => PRIMARY.includes(n.to)).map(({ to, label, Icon, end }) => (
            <li key={to} className="contents">
              <NavLink
                to={to}
                end={end}
                onClick={() => setMore(false)}
                className={({ isActive }) =>
                  cx(
                    "flex h-12 items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
                    isActive ? "bg-accent px-4 text-accent-ink" : "min-w-12 flex-1 text-fg-soft hover:bg-white/[0.07]",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="text-[1.35rem]" />
                    <span className={isActive ? undefined : "sr-only"}>{label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
          <li className="contents">
            <button
              type="button"
              aria-expanded={more}
              onClick={() => setMore((m) => !m)}
              className={cx(
                "flex h-12 items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
                onMoreRoute || more ? "bg-accent px-4 text-accent-ink" : "min-w-12 flex-1 text-fg-soft hover:bg-white/[0.07]",
              )}
            >
              <IconMore className="text-[1.35rem]" />
              <span className={onMoreRoute || more ? undefined : "sr-only"}>More</span>
            </button>
          </li>
        </ul>
        {more && (
          <ul className="absolute bottom-full right-0 mb-2 w-56 rounded-3xl border border-line-strong bg-surface p-2 shadow-[0_16px_40px_rgb(0_0_0/0.6)]">
            {NAV.filter((n) => !PRIMARY.includes(n.to)).map(({ to, label, Icon }) => (
              <li key={to}>
                <NavLink to={to} className={sideLink} onClick={() => setMore(false)}>
                  <Icon className="text-xl" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </div>
  );
}
