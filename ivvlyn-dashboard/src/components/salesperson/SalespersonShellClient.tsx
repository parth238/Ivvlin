"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarCheck2,
  ClipboardList,
  House,
  LogOut,
  Menu,
  Sparkles,
  User2,
  Users,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import ThemeToggle from "@/components/layout/ThemeToggle";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashLightSidebar, dashLightTopbar, dashShellBg } from "@/lib/dashboard/theme-classes";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { useSalesperson } from "@/components/salesperson/SalespersonProvider";

const nav = [
  { label: "Dashboard", href: "/salesperson", icon: House },
  { label: "My Leads", href: "/salesperson/leads", icon: Users },
  { label: "Follow-ups", href: "/salesperson/follow-ups", icon: ClipboardList },
  { label: "Site Visits", href: "/salesperson/site-visits", icon: CalendarCheck2 },
  { label: "Notifications", href: "/salesperson/notifications", icon: Bell },
  { label: "Profile", href: "/salesperson/profile", icon: User2 },
];

export default function SalespersonShellClient({ children }: { children: ReactNode }) {
  const { isLight } = useDashboardTheme();
  const pathname = usePathname() || "";
  const router = useRouter();
  const { salespersonName, projectName, unreadCount } = useSalesperson();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [dateText, setDateText] = useState("");
  const [greeting, setGreeting] = useState("Hello");

  useEffect(() => {
    const now = new Date();
    setDateText(
      new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(now),
    );
    const hour = now.getHours();
    setGreeting(hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => {
      if (mq.matches) setMobileNavOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (supabase) await supabase.auth.signOut();
    } finally {
      router.replace("/login");
      router.refresh();
      setLoggingOut(false);
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col p-5">
      <div>
        <p className={cn("text-[14px] font-semibold tracking-[0.15em]", isLight ? "text-[#1f1710]" : "text-white")}>
          IVVLIN
        </p>
        <p className={cn("mt-1 text-[10px] uppercase tracking-[0.12em]", isLight ? "text-[#8a745e]" : "text-[#555]")}>
          Salesperson Portal
        </p>
      </div>

      <nav className="mt-8 space-y-0.5">
        {nav.map((n) => {
          const Icon = n.icon;
          const active = pathname === n.href || (n.href !== "/salesperson" && pathname.startsWith(n.href));
          return (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setMobileNavOpen(false)}
              className={cn(
                "group relative flex items-center justify-between rounded-lg px-3 py-2.5 text-[13px] transition-colors duration-150",
                isLight
                  ? "text-[#8a745e] hover:bg-[rgba(255,255,255,0.55)] hover:text-[#1f1710]"
                  : "text-[#737373] hover:bg-white/[0.04] hover:text-white",
              )}
            >
              {active ? (
                <motion.span
                  className="absolute left-0 top-1/2 h-6 -translate-y-1/2 rounded-full bg-violet-500"
                  initial={{ width: 0 }}
                  animate={{ width: 3 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                />
              ) : null}
              <span className={cn("flex items-center gap-2.5", active && (isLight ? "text-[#1f1710]" : "text-white"))}>
                <Icon
                  size={17}
                  className={cn(
                    active
                      ? isLight
                        ? "text-[#b88746]"
                        : "text-violet-400"
                      : isLight
                        ? "text-[#b8a48f] group-hover:text-[#1f1710]"
                        : "text-[#555] transition-colors group-hover:text-white",
                  )}
                />
                {n.label}
              </span>
              {n.href.includes("notifications") && unreadCount > 0 ? (
                <span className="rounded-md bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-medium text-violet-200">
                  {unreadCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto">
        <div
          className={cn(
            "rounded-xl border p-4",
            isLight
              ? "dash-glass-card border-[rgba(120,83,45,0.14)] bg-[rgba(255,250,241,0.72)]"
              : "border-[#1A1A1A] bg-[#0D0D0D]",
          )}
        >
          <p className={cn("text-[10px] uppercase tracking-[0.12em]", isLight ? "text-[#9ca3af]" : "text-[#444]")}>
            Assigned
          </p>
          <p className={cn("mt-2 truncate text-[13px] font-medium", isLight ? "text-[#0A0A0A]" : "text-white")}>
            {projectName}
          </p>
          <div className={cn("my-4 h-px", isLight ? "bg-black/[0.06]" : "bg-[#1A1A1A]")} />
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-medium",
                isLight ? "bg-black/[0.06] text-[#0A0A0A]" : "bg-[#1A1A1A] text-white",
              )}
            >
              {salespersonName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className={cn("truncate text-[13px]", isLight ? "text-[#0A0A0A]" : "text-white")}>{salespersonName}</p>
              <p className={cn("truncate text-[11px]", isLight ? "text-[#6b7280]" : "text-[#555]")}>Salesperson</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div data-dashboard-theme={isLight ? "light" : "dark"} className={cn(dashShellBg(isLight))}>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden w-[220px] border-r lg:block",
          isLight ? cn("border-[rgba(80,55,35,0.14)]", dashLightSidebar(true)) : "border-white/[0.06] bg-[#050505]",
        )}
      >
        {sidebar}
      </aside>

      {mobileNavOpen ? (
        <>
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-40 bg-black/55 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside
            className={cn(
              "fixed inset-y-0 left-0 z-50 w-[220px] border-r lg:hidden",
              isLight ? cn("border-[rgba(80,55,35,0.14)]", dashLightSidebar(true)) : "border-white/[0.06] bg-[#050505]",
            )}
          >
            <div className="flex items-center justify-end p-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-lg border",
                  isLight ? "border-black/10 text-[#374151]" : "border-white/10 text-[#cfcfcf]",
                )}
              >
                <X size={16} />
              </button>
            </div>
            {sidebar}
          </aside>
        </>
      ) : null}

      <div className="flex min-h-screen min-w-0 flex-col lg:ml-[220px]">
        <header
          className={cn(
            "sticky top-0 z-30 border-b pt-safe backdrop-blur-md lg:pt-0",
            isLight ? cn("border-[rgba(80,55,35,0.14)]", dashLightTopbar(true)) : "border-white/[0.06] bg-black/80",
          )}
        >
          <div className="mx-auto flex min-h-[56px] w-full max-w-[1600px] items-center justify-between gap-2 px-3 py-2 sm:gap-6 sm:px-6 lg:min-h-[72px] lg:py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen((v) => !v)}
                  className={cn(
                    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border lg:hidden transition-colors",
                    isLight
                      ? "border-black/15 bg-white text-[#111] shadow-sm hover:bg-black/[0.04]"
                      : "border-white/[0.1] bg-white/[0.03] text-[#cfcfcf]",
                  )}
                  aria-label="Open sidebar menu"
                >
                  <Menu className="size-[17px]" />
                </button>
                <p
                  className={cn(
                    "truncate text-[16px] font-semibold tracking-tight sm:text-[18px] lg:text-[20px]",
                    isLight ? "text-[#0A0A0A]" : "text-white",
                  )}
                >
                  {greeting}, {salespersonName}
                </p>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                    isLight
                      ? "border-violet-600/35 bg-violet-100/90 text-violet-950 shadow-sm"
                      : "border-violet-500/30 bg-violet-500/15 text-violet-200",
                  )}
                >
                  <Sparkles className={cn("size-3", isLight ? "text-violet-700" : "text-violet-300 opacity-90")} />
                  Live
                </span>
              </div>
              <p className={cn("mt-0.5 hidden truncate text-[12px] sm:block lg:text-[13px]", isLight ? "text-[#666]" : "text-[#737373]")}>
                Assigned project:{" "}
                <span className={isLight ? "text-[#111] font-medium" : "text-[#a3a3a3]"}>{projectName}</span>
                <span className="hidden md:inline"> · {dateText}</span>
              </p>
              <p className={cn("mt-0.5 hidden truncate text-[11px] md:block", isLight ? "text-[#777]" : "text-[#737373]")}>
                Your assigned {projectName} workspace.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 md:gap-5">
              <div
                className={cn(
                  "hidden md:flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium",
                  isLight
                    ? "border-black/10 bg-white text-[#222] shadow-sm"
                    : "border-white/[0.08] bg-white/[0.03] text-[#a3a3a3]",
                )}
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-40" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                All systems operational
              </div>

              <ThemeToggle />

              <button
                type="button"
                onClick={() => router.push("/salesperson/notifications")}
                className={cn(
                  "relative flex h-9 w-9 items-center justify-center rounded-xl border transition-colors lg:h-10 lg:w-10",
                  isLight
                    ? "border-black/10 bg-white text-[#111] shadow-sm hover:border-black/20 hover:bg-black/[0.04]"
                    : "border-white/[0.08] bg-white/[0.04] text-[#a3a3a3] hover:border-violet-500/30 hover:bg-violet-500/10 hover:text-white",
                )}
                aria-label="Notifications"
              >
                <Bell className="size-[17px] lg:size-[18px]" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-violet-600 px-1 text-[9px] font-semibold text-white lg:h-[18px] lg:min-w-[18px] lg:text-[10px]">
                    {Math.min(9, unreadCount)}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-xl border px-2.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70 lg:h-10 lg:px-3",
                  isLight
                    ? "border-black/10 bg-white text-[#111] shadow-sm hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                    : "border-white/[0.1] bg-white/[0.03] text-[#d4d4d4] hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-white",
                )}
                aria-label={loggingOut ? "Logging out" : "Logout"}
              >
                <LogOut className="size-4" />
                <span className="hidden sm:inline">{loggingOut ? "Logging out..." : "Logout"}</span>
              </button>

              <div className={cn("hidden h-8 w-px md:block", isLight ? "bg-black/[0.08]" : "bg-white/[0.08]")} />

              <div className="relative hidden text-right sm:block">
                <p
                  className={cn(
                    "max-w-[200px] truncate text-[12px] font-medium md:max-w-[240px] md:text-[13px]",
                    isLight ? "text-[#0A0A0A]" : "text-white",
                  )}
                >
                  {salespersonName}
                </p>
                <p
                  className={cn(
                    "mt-1 inline-flex items-center rounded-lg border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em]",
                    isLight
                      ? "border-black/10 bg-white/70 text-[#374151]"
                      : "border-white/[0.15] bg-white/[0.04] text-[#e5e5e5]",
                  )}
                >
                  Salesperson
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-4 sm:px-6 sm:py-5">{children}</main>
      </div>
    </div>
  );
}
