"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { useToast } from "./toast";

interface RunningCycle { cycle_id: string; name: string; cycle_number: string | null; cycle_expected_end_at: string }
interface MachineRow extends Partial<RunningCycle> { name: string; blocked: boolean; incident_id: string | null }

const INCIDENT_KEY = "wimed.incidents.alerted";

const STORE_KEY = "wimed.cycles.alerted";

function loadAlerted(): Set<string> {
  try { return new Set(JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? "[]") as string[]); } catch { return new Set(); }
}
function saveAlerted(s: Set<string>) {
  try { window.sessionStorage.setItem(STORE_KEY, JSON.stringify([...s].slice(-50))); } catch { /* sin almacenamiento */ }
}

/** Sonido breve de dos tonos; los navegadores pueden bloquearlo hasta que la persona toque la pantalla. */
function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.22].forEach((delay, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = i === 0 ? 880 : 660;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.22);
    });
    setTimeout(() => void ctx.close(), 900);
  } catch { /* sin audio */ }
}

/**
 * Avisa dentro de la app (aviso, sonido y vibración) cuando se cumple el tiempo de un ciclo
 * y cuando un equipo queda bloqueado por un incidente (también refresca la pantalla si cambió).
 * No libera cajas: solo recuerda confirmar el resultado. Funciona con la app abierta;
 * las notificaciones con la app cerrada serían una fase aparte.
 */
export function CycleWatcher() {
  const toast = useToast();
  const router = useRouter();
  const now = useNow();
  const [cycles, setCycles] = useState<RunningCycle[]>([]);
  const alerted = useRef<Set<string> | null>(null);
  const knownBlocked = useRef<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    let cancelled = false;
    const load = async () => {
      const { data } = await supabase.from("machine_overview").select("cycle_id, name, cycle_number, cycle_expected_end_at, blocked, incident_id");
      if (cancelled) return;
      const rows = (data ?? []) as MachineRow[];
      setCycles(rows.filter((r): r is MachineRow & RunningCycle => Boolean(r.cycle_id && r.cycle_expected_end_at)));

      // Equipos bloqueados: avisa una vez por incidente y por sesión, y refresca la pantalla si el conjunto cambió.
      const blocked = rows.filter((r) => r.blocked && r.incident_id);
      const signature = blocked.map((r) => r.incident_id).sort().join(",");
      let seen: Set<string>;
      try { seen = new Set(JSON.parse(window.sessionStorage.getItem(INCIDENT_KEY) ?? "[]") as string[]); } catch { seen = new Set(); }
      let fresh = false;
      for (const r of blocked) {
        if (r.incident_id && !seen.has(r.incident_id)) {
          seen.add(r.incident_id);
          fresh = true;
          toast.alert(`${r.name} está bloqueado por un incidente. Esterilización debe evaluarlo antes de volver a usarlo.`);
        }
      }
      if (fresh) {
        try { window.sessionStorage.setItem(INCIDENT_KEY, JSON.stringify([...seen].slice(-50))); } catch { /* sin almacenamiento */ }
        beep();
        try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([300, 120, 300]); } catch { /* sin vibración */ }
      }
      if (knownBlocked.current !== null && knownBlocked.current !== signature) router.refresh();
      knownBlocked.current = signature;
    };
    void load();
    const poll = setInterval(load, 60_000); // respaldo si se corta la conexión en vivo
    const channel = supabase.channel("wimed-cycle-watcher")
      .on("postgres_changes", { event: "*", schema: "public", table: "machine_cycles" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "machine_incidents" }, () => void load());
    channel.subscribe();
    return () => {
      cancelled = true;
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const notify = useCallback((c: RunningCycle) => {
    toast.alert(`${c.name}${c.cycle_number ? ` · ciclo ${c.cycle_number}` : ""}: terminó el tiempo. Confirma el resultado en «Equipos».`);
    beep();
    try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([200, 100, 200]); } catch { /* sin vibración */ }
  }, [toast]);

  useEffect(() => {
    if (now === null) return;
    alerted.current ??= loadAlerted();
    let changed = false;
    for (const c of cycles) {
      if (Date.parse(c.cycle_expected_end_at) <= now && !alerted.current.has(c.cycle_id)) {
        alerted.current.add(c.cycle_id);
        changed = true;
        notify(c);
      }
    }
    if (changed) saveAlerted(alerted.current);
  }, [now, cycles, notify]);

  return null;
}
