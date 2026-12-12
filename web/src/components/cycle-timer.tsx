"use client";
import { cn } from "@/lib/utils";
import { cycleInfo, formatClock, formatCountdown } from "@/lib/cycle";
import { useNow } from "@/lib/use-now";
import { Elapsed } from "./elapsed";
import type { MachineOverview } from "@/lib/types";

/**
 * Cuenta regresiva (h:mm:ss), barra de progreso y hora estimada de término de un ciclo en curso.
 * La hora de término vive en la base de datos: si cierras la app el contador sigue al volver.
 */
export function CycleTimer({ m }: { m: MachineOverview }) {
  const now = useNow();
  const info = cycleInfo(m, now);
  if (info.phase === "none") return null;

  // Ciclos cargados antes de existir la hora estimada: solo se informa el tiempo transcurrido.
  if (info.endMs === null) {
    return (
      <p className="text-xs text-slate-600">
        Ciclo iniciado hace <strong><Elapsed since={m.cycle_started_at} /></strong>
        {m.cycle_started_by && <> por {m.cycle_started_by}</>}{m.cycle_program && <> · {m.cycle_program}</>}
      </p>
    );
  }

  const awaiting = info.phase === "awaiting";
  const pct = Math.round((awaiting ? 1 : info.progress ?? 0) * 100);
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-600">
        {m.cycle_number && <>Ciclo N° <strong className="text-slate-800">{m.cycle_number}</strong></>}
        {m.cycle_program && <>{m.cycle_number ? " · " : ""}{m.cycle_program}</>}
        {m.cycle_started_by && <> · {m.cycle_started_by}</>}
      </p>
      {awaiting ? (
        <div className="rounded-lg bg-amber-500/10 px-3 py-2 ring-1 ring-amber-500/30">
          <p className="text-sm font-bold text-amber-800">Tiempo cumplido</p>
          <p className="text-xs text-amber-800/90">Confirma el resultado real. Las cajas siguen dentro del equipo hasta que lo hagas.</p>
        </div>
      ) : (
        <p className="text-3xl font-extrabold tabular-nums tracking-tight text-sky-700" aria-live="off">
          {info.remainingMs === null ? "…" : formatCountdown(info.remainingMs)}
        </p>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Avance del ciclo">
        <div className={cn("h-full rounded-full transition-[width] duration-1000 ease-linear", awaiting ? "bg-amber-500" : "bg-sky-500")} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[11px] text-slate-500">
        Inicio {info.startMs ? formatClock(info.startMs) : "—"} · término estimado <strong className="text-slate-700">{formatClock(info.endMs)}</strong>
        {m.cycle_duration_min ? <> · {m.cycle_duration_min} min</> : null}
      </p>
    </div>
  );
}
