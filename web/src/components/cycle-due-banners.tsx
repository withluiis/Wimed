"use client";
import Link from "next/link";
import { AlertIcon, CheckCircleIcon } from "./icons";
import { cycleInfo } from "@/lib/cycle";
import { useNow } from "@/lib/use-now";
import type { MachineOverview } from "@/lib/types";

/**
 * Avisos del panel para ciclos cuyo tiempo ya se cumplió (amarillo, hay que confirmar el resultado).
 * Si no hay nada más que atender (`calm`), muestra la franja verde «Todo en orden».
 */
export function CycleDueBanners({ machines, calm }: { machines: MachineOverview[]; calm: boolean }) {
  const now = useNow();
  const due = machines.filter((m) => cycleInfo(m, now).phase === "awaiting");
  if (due.length === 0) {
    if (!calm) return null;
    return (
      <p className="rise flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm font-medium text-emerald-800 ring-1 ring-emerald-500/25">
        <CheckCircleIcon width={18} height={18} /> Todo en orden · sin alertas ni reprocesos urgentes
      </p>
    );
  }
  return (
    <ul className="space-y-2" aria-label="Ciclos por confirmar">
      {due.map((m) => (
        <li key={m.id}>
          <Link href="/equipos" className="lift flex items-center gap-2.5 rounded-xl bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-800 ring-1 ring-amber-500/30">
            <AlertIcon width={18} height={18} className="shrink-0" />
            <span className="min-w-0 flex-1">
              {m.name}{m.cycle_number ? ` · ciclo ${m.cycle_number}` : ""} terminó · {m.items_count} caja{Number(m.items_count) === 1 ? "" : "s"} esperando confirmación
            </span>
            <span aria-hidden>→</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
