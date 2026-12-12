"use client";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { TONE_ACCENT, MACHINE_TYPE_LABELS } from "@/lib/labels";
import { cycleInfo, formatCountdown, machineDisplay } from "@/lib/cycle";
import { useNow } from "@/lib/use-now";
import { Elapsed } from "./elapsed";
import type { MachineOverview } from "@/lib/types";

/** Texto de la ficha de un equipo (estado y tiempo) con el reloj en vivo. */
export function MachineLines({ m }: { m: MachineOverview }) {
  const now = useNow();
  const d = machineDisplay(m, now);
  const info = cycleInfo(m, now);
  const accent = TONE_ACCENT[d.tone];
  const boxes = `${m.items_count} caja${Number(m.items_count) === 1 ? "" : "s"}`;
  const pending = Number(m.incident_held_pending);
  return (
    <>
      <p className={cn("mt-1.5 text-xs font-semibold", accent.text)}>{d.label}</p>
      <p className="text-[11px] text-slate-500">
        {m.blocked ? (pending > 0 ? `Incidente · ${pending} caja${pending === 1 ? "" : "s"} retenida${pending === 1 ? "" : "s"}` : "Incidente por evaluar")
          : m.status !== "in_use" ? "Sin carga"
          : info.phase === "awaiting" ? <>{boxes} · confirmar resultado</>
          : info.remainingMs !== null ? <>{boxes} · <span className="font-semibold tabular-nums text-slate-700">{formatCountdown(info.remainingMs)}</span></>
          : <>{boxes} · <Elapsed since={m.cycle_started_at} /></>}
      </p>
    </>
  );
}

/** Punto de color del equipo (pulsa mientras procesa o espera confirmación). */
export function MachineDot({ m, className }: { m: MachineOverview; className?: string }) {
  const now = useNow();
  const d = machineDisplay(m, now);
  return <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", TONE_ACCENT[d.tone].dot, (m.status === "in_use" || m.blocked) && "pulse-urgent", className)} aria-hidden />;
}

/** Ficha compacta de equipo para el panel. */
export function MachineTile({ m }: { m: MachineOverview }) {
  return (
    <Link href="/equipos" className="lift block rounded-xl bg-card p-3 ring-1 ring-slate-200/80 hover:ring-brand-500/40">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-semibold text-slate-900">{m.name}</p>
        <MachineDot m={m} />
      </div>
      <p className="text-[11px] text-slate-500">{MACHINE_TYPE_LABELS[m.type].one}</p>
      <MachineLines m={m} />
    </Link>
  );
}
