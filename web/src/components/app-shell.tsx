"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { Logo } from "@/components/logo";
import { getSupabase } from "@/lib/supabase/client";
import { ROLE_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Profile } from "@/lib/types";
import {
  BoxIcon, HistoryIcon, HomeIcon, LogoutIcon, MachineIcon, MenuIcon, QrIcon, ScanIcon, TruckIcon, UsersIcon, XIcon,
} from "./icons";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
interface Item { href: string; label: string; icon: Icon; adminOnly?: boolean }

const ITEMS: Item[] = [
  { href: "/", label: "Panel", icon: HomeIcon },
  { href: "/escanear", label: "Escanear", icon: ScanIcon },
  { href: "/inventario", label: "Inventario", icon: BoxIcon },
  { href: "/equipos", label: "Equipos", icon: MachineIcon },
  { href: "/proveedores", label: "Proveedores", icon: TruckIcon },
  { href: "/historial", label: "Historial", icon: HistoryIcon },
  { href: "/etiquetas", label: "Etiquetas QR", icon: QrIcon },
  { href: "/admin/usuarios", label: "Usuarios", icon: UsersIcon, adminOnly: true },
];
const MOBILE_MAIN = ["/", "/inventario", "/escanear", "/equipos"];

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
  const items = ITEMS.filter((i) => !i.adminOnly || profile.role === "admin");
  const mobileMain = MOBILE_MAIN.map((h) => items.find((i) => i.href === h)!);
  const mobileMore = items.filter((i) => !MOBILE_MAIN.includes(i.href));

  return (
    <div className="min-h-dvh">
      {/* Barra lateral (computador) */}
      <aside className="no-print fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-3 px-5 pb-3 pt-5">
          <Logo size={44} className="h-11 w-11 shrink-0" />
          <div className="min-w-0">
            <p className="text-2xl font-extrabold leading-none tracking-tight text-brand-700">Wimed</p>
            <p className="mt-1 truncate text-xs text-slate-500">{centerName}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {items.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition",
                isActive(i.href) ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              <i.icon /> {i.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4">
          <p className="truncate text-sm font-semibold text-slate-900">{profile.full_name}</p>
          <p className="mb-2 text-xs text-slate-500">{ROLE_LABELS[profile.role]}</p>
          <SignOutButton className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-red-700" />
        </div>
      </aside>

      {/* Barra superior (teléfono) */}
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          <Logo size={34} className="h-[34px] w-[34px] shrink-0" />
          <div>
            <p className="text-lg font-extrabold leading-none text-brand-700">Wimed</p>
            <p className="text-[11px] text-slate-500">{centerName}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="max-w-[10rem] truncate text-sm font-semibold text-slate-900">{profile.full_name}</p>
          <p className="text-[11px] text-slate-500">{ROLE_LABELS[profile.role]}</p>
        </div>
      </header>

      <main className="pb-28 lg:pb-10 lg:pl-60">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">{children}</div>
      </main>

      {/* Navegación inferior (teléfono) */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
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
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg ring-4 ring-white"><i.icon width={26} height={26} /></span>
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
        <div className="no-print fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] mx-3 rounded-2xl bg-white p-2 shadow-xl" onClick={(e) => e.stopPropagation()}>
            {mobileMore.map((i) => (
              <Link key={i.href} href={i.href} onClick={() => setMore(false)} className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                <i.icon /> {i.label}
              </Link>
            ))}
            <SignOutButton className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-50" />
          </div>
        </div>
      )}
    </div>
  );
}
