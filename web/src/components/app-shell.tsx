"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type ComponentType, type ReactNode, type SVGProps } from "react";
import { Logo } from "@/components/logo";
import { getSupabase } from "@/lib/supabase/client";
import { ROLE_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Profile } from "@/lib/types";
import {
  BoxIcon, HistoryIcon, HomeIcon, LogoutIcon, MachineIcon, MenuIcon, QrIcon, ScanIcon, SearchIcon, SidebarIcon, TraceIcon,
  TruckIcon, UsersIcon, XIcon,
} from "./icons";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
interface Item { href: string; label: string; icon: Icon; adminOnly?: boolean }

const ITEMS: Item[] = [
  { href: "/", label: "Panel", icon: HomeIcon },
  { href: "/escanear", label: "Escanear", icon: ScanIcon },
  { href: "/trazar", label: "Trazar caja", icon: TraceIcon },
  { href: "/inventario", label: "Inventario", icon: BoxIcon },
  { href: "/equipos", label: "Equipos", icon: MachineIcon },
  { href: "/proveedores", label: "Proveedores", icon: TruckIcon },
  { href: "/historial", label: "Historial", icon: HistoryIcon },
  { href: "/etiquetas", label: "Etiquetas QR", icon: QrIcon },
  { href: "/admin/usuarios", label: "Usuarios", icon: UsersIcon, adminOnly: true },
];
const MOBILE_MAIN = ["/", "/inventario", "/escanear", "/equipos"];

/** Preferencia de barra lateral plegada, guardada en este navegador (no en la base de datos). */
const SIDEBAR_KEY = "wimed.sidebar.collapsed";
const SIDEBAR_EVENT = "wimed:sidebar";
function subscribeSidebar(cb: () => void) {
  window.addEventListener(SIDEBAR_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(SIDEBAR_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function readSidebar() {
  try { return window.localStorage.getItem(SIDEBAR_KEY) === "1"; } catch { return false; }
}
function useSidebarCollapsed(): [boolean, () => void] {
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const toggle = () => {
    try { window.localStorage.setItem(SIDEBAR_KEY, collapsed ? "0" : "1"); } catch { /* sin almacenamiento: no se recuerda */ }
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  };
  return [collapsed, toggle];
}

function useActive() {
  const pathname = usePathname();
  return (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
}

export function SignOutButton({ className, children }: { className?: string; children?: ReactNode }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await getSupabase().auth.signOut();
        router.replace("/login");
        router.refresh();
      }}
    >
      {children ?? <><LogoutIcon /> Cerrar sesión</>}
    </button>
  );
}

export function AppShell({ profile, centerName, children }: { profile: Profile; centerName: string; children: ReactNode }) {
  const isActive = useActive();
  const [more, setMore] = useState(false);
  const [collapsed, toggleSidebar] = useSidebarCollapsed();
  const items = ITEMS.filter((i) => !i.adminOnly || profile.role === "admin");
  const mobileMain = MOBILE_MAIN.map((h) => items.find((i) => i.href === h)!);
  const mobileMore = items.filter((i) => !MOBILE_MAIN.includes(i.href));

  return (
    <div className="min-h-dvh">
      {/* Barra lateral (computador), plegable */}
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-20 hidden flex-col border-r border-slate-200 bg-card transition-[width] duration-200 lg:flex",
          collapsed ? "w-[4.5rem]" : "w-60",
        )}
      >
        <div className={cn("flex items-center gap-3 pb-3 pt-5", collapsed ? "justify-center px-2" : "px-5")}>
          <Logo size={collapsed ? 38 : 44} className={cn("shrink-0", collapsed ? "h-[38px] w-[38px]" : "h-11 w-11")} />
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tracking-tight text-brand-700">WiMed</p>
              <p className="mt-1 truncate text-xs text-slate-500">{centerName}</p>
            </div>
          )}
        </div>

        <div className={cn("pb-1 pt-2", collapsed ? "px-2" : "px-3")}>
          <Link
            href="/escanear"
            title="Escanear QR"
            className={cn("btn-aqua lift flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white", collapsed && "px-0")}
          >
            <ScanIcon width={20} height={20} /> {!collapsed && "Escanear QR"}
          </Link>
        </div>

        <nav className={cn("flex-1 space-y-1 overflow-y-auto py-2", collapsed ? "px-2" : "px-3")}>
          {items.filter((i) => i.href !== "/escanear").map((i) => (
            <Link
              key={i.href}
              href={i.href}
              title={collapsed ? i.label : undefined}
              aria-label={collapsed ? i.label : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg py-2.5 text-sm font-semibold transition",
                collapsed ? "justify-center px-0" : "px-3",
                isActive(i.href) ? "bg-brand-500/15 text-brand-800" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              <i.icon /> {!collapsed && i.label}
            </Link>
          ))}
        </nav>

        <div className={cn("border-t border-slate-200", collapsed ? "p-2" : "p-4")}>
          {!collapsed && (
            <>
              <p className="truncate text-sm font-semibold text-slate-900">{profile.full_name}</p>
              <p className="mb-2 text-xs text-slate-500">{ROLE_LABELS[profile.role]}</p>
            </>
          )}
          <div className={cn("flex items-center", collapsed ? "flex-col gap-1" : "justify-between")}>
            <SignOutButton className="flex items-center gap-2 rounded-lg p-1.5 text-sm font-medium text-slate-600 hover:text-red-700">
              <LogoutIcon /> {!collapsed && "Cerrar sesión"}
            </SignOutButton>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={collapsed ? "Expandir menú" : "Plegar menú"}
              aria-pressed={collapsed}
              title={collapsed ? "Expandir menú" : "Plegar menú"}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <SidebarIcon />
            </button>
          </div>
        </div>
      </aside>

      {/* Barra superior (teléfono) */}
      <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200 bg-card/95 px-4 py-2 backdrop-blur lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Logo size={32} className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <p className="text-base font-extrabold leading-none text-brand-700">WiMed</p>
            <p className="truncate text-[11px] text-slate-500">{centerName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="min-w-0 text-right">
            <p className="max-w-[7.5rem] truncate text-xs font-semibold text-slate-900">{profile.full_name}</p>
            <p className="text-[10px] text-slate-500">{ROLE_LABELS[profile.role]}</p>
          </div>
          <Link href="/trazar" aria-label="Trazar o buscar una caja" className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 active:scale-95">
            <SearchIcon width={20} height={20} />
          </Link>
        </div>
      </header>

      <main className={cn("pb-28 transition-[padding] duration-200 lg:pb-10", collapsed ? "lg:pl-[4.5rem]" : "lg:pl-60")}>
        <div className="mx-auto max-w-[88rem] px-4 py-4 sm:px-6 lg:px-8 lg:py-6">{children}</div>
      </main>

      {/* Navegación inferior (teléfono) */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5 items-end">
          {mobileMain.map((i) => {
            const center = i.href === "/escanear";
            return (
              <li key={i.href} className="flex justify-center">
                <Link
                  href={i.href}
                  onClick={() => setMore(false)}
                  className={cn(
                    "flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold",
                    isActive(i.href) ? "text-brand-700" : "text-slate-500",
                    center && "-mt-5",
                  )}
                >
                  {center ? (
                    <span className="btn-aqua flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg ring-4 ring-card"><i.icon width={26} height={26} /></span>
                  ) : (
                    <i.icon />
                  )}
                  {i.label}
                </Link>
              </li>
            );
          })}
          <li className="flex justify-center">
            <button type="button" onClick={() => setMore((v) => !v)} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold", more ? "text-brand-700" : "text-slate-500")}>
              {more ? <XIcon /> : <MenuIcon />} Más
            </button>
          </li>
        </ul>
      </nav>
      {more && (
        <div className="no-print fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] mx-3 rounded-2xl bg-card p-2 shadow-xl" onClick={(e) => e.stopPropagation()}>
            {mobileMore.map((i) => (
              <Link key={i.href} href={i.href} onClick={() => setMore(false)} className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                <i.icon /> {i.label}
              </Link>
            ))}
            <SignOutButton className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-500/10" />
          </div>
        </div>
      )}
    </div>
  );
}
