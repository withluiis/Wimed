"use client";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ChevronDownIcon } from "./icons";

/**
 * Sección con título. En el celular se puede plegar para ahorrar desplazamiento;
 * en pantallas grandes siempre se muestra completa.
 */
export function Collapsible({ title, badge, defaultOpen = false, action, children, className }: {
  title: string;
  badge?: ReactNode;
  defaultOpen?: boolean;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={cn("rounded-xl bg-card ring-1 ring-slate-200/80", className)}>
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 text-left lg:pointer-events-none"
        >
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">{title}</h2>
          {badge}
          <ChevronDownIcon width={16} height={16} className={cn("ml-auto text-slate-500 transition-transform lg:hidden", open && "rotate-180")} />
        </button>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className={cn("px-4 pb-4", open ? "block" : "hidden lg:block")}>{children}</div>
    </section>
  );
}
