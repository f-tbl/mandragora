"use client";

import { LogOut, Map as MapIcon, ShieldAlert, Stethoscope } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { RiskPulse } from "@/models/risk";
import { logout } from "../actions";
import { RISK_SEEN_EVENT, unseenCount } from "./risk-seen";

const LINKS = [
  { href: "/", label: "Diagnosticar", icon: Stethoscope },
  { href: "/campos", label: "Mis campos", icon: MapIcon },
  { href: "/riesgo", label: "Riesgo", icon: ShieldAlert },
] as const;

/** Alerts newer than the last visit to /riesgo; 0 until localStorage is read. */
function useNewAlerts(pulse: RiskPulse | null | undefined) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const dates = pulse?.activeAlertDates ?? [];
    const sync = () => setCount(unseenCount(dates));
    sync();
    window.addEventListener(RISK_SEEN_EVENT, sync);
    return () => window.removeEventListener(RISK_SEEN_EVENT, sync);
  }, [pulse]);
  return count;
}

function Badge({
  count,
  className = "",
}: {
  count: number;
  className?: string;
}) {
  if (!count) return null;
  return (
    <span
      className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-pollen px-1.5 font-mono text-[11px] font-semibold text-ink ${className}`}
    >
      {count}
      <span className="sr-only">
        {count === 1 ? " alerta nueva" : " alertas nuevas"}
      </span>
    </span>
  );
}

function isActive(pathname: string | null, href: string) {
  if (pathname === null) return false;
  // The home page is the new diagnosis; saved diagnoses belong to it too.
  if (href === "/")
    return pathname === "/" || pathname.startsWith("/diagnosticos");
  return pathname.startsWith(href);
}

function Wordmark({ compact }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-pollen/60"
    >
      <span
        aria-hidden
        className={`mandrake shrink-0 text-ink-foreground ${compact ? "h-8 w-5" : "h-11 w-7"}`}
      />
      <span
        className={`font-semibold tracking-tight ${compact ? "text-lg" : "text-xl"}`}
      >
        Mandrágora
      </span>
    </Link>
  );
}

/**
 * Phones get a slim top bar (the chat composer owns the bottom edge);
 * desktops get a fixed side rail.
 */
export function AppNav({ pulse }: { pulse?: RiskPulse | null }) {
  const alerts = useNewAlerts(pulse);
  return <NavShell pathname={usePathname()} alerts={alerts} />;
}

/** Rendered without an active item while the pathname isn't known yet. */
export function NavShell({
  pathname,
  alerts = 0,
}: {
  pathname: string | null;
  alerts?: number;
}) {
  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-2 bg-ink px-3 text-ink-foreground lg:hidden">
        <Wordmark compact />
        <nav aria-label="Principal" className="flex items-center gap-1">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-pollen/60 ${active ? "bg-ink-foreground/15 text-ink-foreground" : "text-ink-muted hover:text-ink-foreground"}`}
              >
                <span className="relative">
                  <Icon className="size-5" aria-hidden />
                  {href === "/riesgo" && (
                    <Badge
                      count={alerts}
                      className="absolute -top-2 -right-2.5 h-4 min-w-4 px-1 text-[10px]"
                    />
                  )}
                </span>
                <span className="max-sm:sr-only">{label}</span>
              </Link>
            );
          })}
          <form action={logout}>
            <button
              type="submit"
              aria-label="Cerrar sesión"
              className="flex size-11 items-center justify-center rounded-lg text-ink-muted outline-none hover:text-ink-foreground focus-visible:ring-3 focus-visible:ring-pollen/60"
            >
              <LogOut className="size-5" aria-hidden />
            </button>
          </form>
        </nav>
      </header>

      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-hidden bg-ink text-ink-foreground lg:flex">
        <div className="px-6 pt-7 pb-8">
          <Wordmark />
          <p className="mt-2 pl-[2.375rem] font-mono text-[11px] leading-snug text-ink-muted">
            IA para la sanidad
            <br />
            de tus cultivos
          </p>
        </div>

        <nav aria-label="Principal" className="flex flex-col gap-1 px-3">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`group relative flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-pollen/60 ${active ? "bg-ink-foreground/10 text-ink-foreground" : "text-ink-muted hover:bg-ink-foreground/5 hover:text-ink-foreground"}`}
              >
                <span
                  aria-hidden
                  className={`absolute inset-y-2 left-0 w-[3px] rounded-full bg-pollen transition-opacity ${active ? "opacity-100" : "opacity-0"}`}
                />
                <Icon className="size-5" aria-hidden />
                {label}
                {href === "/riesgo" && (
                  <Badge count={alerts} className="ml-auto" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* The engraving bleeding off the rail's lower edge. */}
        <span
          aria-hidden
          className="mandrake pointer-events-none absolute -bottom-16 -left-10 h-[26rem] w-72 text-ink-foreground opacity-[0.07]"
        />

        <form action={logout} className="relative mt-auto px-3 pb-5">
          <button
            type="submit"
            className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-[15px] font-medium text-ink-muted outline-none hover:bg-ink-foreground/5 hover:text-ink-foreground focus-visible:ring-3 focus-visible:ring-pollen/60"
          >
            <LogOut className="size-5" aria-hidden />
            Cerrar sesión
          </button>
        </form>
      </aside>
    </>
  );
}
