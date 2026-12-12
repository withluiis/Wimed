import type { MachineOverview, MachineType } from "./types";
import { MACHINE_STATUS_META, type Tone } from "./labels";

export type CyclePhase = "none" | "running" | "awaiting";

export interface CycleInfo {
  phase: CyclePhase;
  /** Milisegundos que faltan (negativo = ya pasó). `null` si el ciclo no tiene término estimado o aún no se conoce la hora. */
  remainingMs: number | null;
  /** 0 a 1; `null` si no se puede calcular. */
  progress: number | null;
  endMs: number | null;
  startMs: number | null;
}

/**
 * Estado del ciclo de un equipo calculado en el navegador con la hora de término guardada en el servidor,
 * así la cuenta regresiva sigue correcta aunque la app se cierre y se vuelva a abrir.
 */
export function cycleInfo(m: Pick<MachineOverview, "status" | "cycle_started_at" | "cycle_expected_end_at" | "cycle_phase">, now: number | null): CycleInfo {
  if (m.status !== "in_use") return { phase: "none", remainingMs: null, progress: null, endMs: null, startMs: null };
  const startMs = m.cycle_started_at ? Date.parse(m.cycle_started_at) : null;
  const endMs = m.cycle_expected_end_at ? Date.parse(m.cycle_expected_end_at) : null;
  if (endMs === null) return { phase: "running", remainingMs: null, progress: null, endMs, startMs };
  if (now === null) {
    // Antes de hidratar: se usa la fase calculada por el servidor.
    return { phase: m.cycle_phase === "awaiting_confirmation" ? "awaiting" : "running", remainingMs: null, progress: null, endMs, startMs };
  }
  const remainingMs = endMs - now;
  const total = startMs !== null ? endMs - startMs : null;
  const progress = total && total > 0 ? Math.min(1, Math.max(0, (now - (startMs as number)) / total)) : null;
  return { phase: remainingMs <= 0 ? "awaiting" : "running", remainingMs, progress, endMs, startMs };
}

/** Etiqueta y color del equipo: verde disponible, azul en proceso, amarillo pendiente de confirmar, gris mantención, rojo bloqueado por incidente. */
export function machineDisplay(m: MachineOverview, now: number | null): { label: string; tone: Tone; awaiting: boolean } {
  if (m.blocked) return { label: "Bloqueado", tone: "red", awaiting: false };
  const info = cycleInfo(m, now);
  if (info.phase === "awaiting") return { label: "Pendiente de confirmar", tone: "amber", awaiting: true };
  const meta = MACHINE_STATUS_META[m.status];
  return { label: meta.label, tone: meta.tone, awaiting: false };
}

/** 3725000 → "1:02:05" */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const mm = Math.floor((total % 3600) / 60);
  const ss = total % 60;
  return `${h}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

/** Hora local de Chile, "21:48". */
export function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Santiago" });
}

export interface ProgramPreset { label: string; minutes: number }

/**
 * Programas sugeridos (editables). Son una ayuda genérica: la duración real siempre se puede cambiar
 * y se guarda por ciclo en la base de datos.
 */
export const PROGRAM_PRESETS: Record<MachineType, ProgramPreset[]> = {
  autoclave: [
    { label: "Vapor 134 °C · 18 min", minutes: 18 },
    { label: "Vapor 121 °C · 30 min", minutes: 30 },
  ],
  peroxide: [
    { label: "Peróxido · ciclo estándar", minutes: 47 },
    { label: "Peróxido · ciclo corto", minutes: 28 },
  ],
  washer: [{ label: "Lavado estándar", minutes: 45 }],
  ultrasound: [{ label: "Ultrasonido", minutes: 15 }],
  other: [],
};
