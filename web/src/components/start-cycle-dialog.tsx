"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "./app-context";
import { Modal } from "./modal";
import { QrScanner } from "./qr-scanner";
import { ScanInput } from "./scan-input";
import { useToast } from "./toast";
import { Alert, Badge, Button, Field, UrgentBadge, inputClass } from "./ui";
import { CODE_PATTERN, parseScannedCode } from "@/lib/code";
import { PROGRAM_PRESETS, formatClock } from "@/lib/cycle";
import { friendlyError } from "@/lib/errors";
import { LOADABLE, MACHINE_TYPE_LABELS } from "@/lib/labels";
import { getSupabase } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import type { InstrumentOverview, LocationKind, MachineOverview, MachineType } from "@/lib/types";

const isWasher = (t: MachineType) => t === "washer" || t === "ultrasound";
const expectedKinds = (t: MachineType): LocationKind[] => (isWasher(t) ? ["dirty", "washing"] : ["assembly", "processing"]);
const OTHER = "__other";

/**
 * «Registrar inicio del ciclo»: equipo, cajas, programa, duración estimada, número de ciclo y operador.
 * Si no se pasa `machine`, primero se elige un equipo disponible (así «En proceso» siempre queda ligado a un equipo).
 */
export function StartCycleDialog({ machine, presetIds, processingOnly, onClose, onDone }: {
  machine?: MachineOverview;
  presetIds?: string[];
  /** Solo equipos de proceso (autoclave / STERRAD), p. ej. al elegir «En proceso» desde un movimiento. */
  processingOnly?: boolean;
  onClose: () => void;
  onDone?: () => void;
}) {
  const { profile } = useApp();
  const router = useRouter();
  const toast = useToast();
  const supabase = getSupabase();
  const now = useNow();

  const [machines, setMachines] = useState<MachineOverview[] | null>(machine ? [machine] : null);
  const [machineId, setMachineId] = useState<string | null>(machine?.id ?? null);
  const current = machines?.find((m) => m.id === machineId) ?? null;

  useEffect(() => {
    if (machine) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("machine_overview").select("*").eq("status", "available").order("type").order("name");
      const list = ((data ?? []) as MachineOverview[]).filter((m) => !m.blocked && LOADABLE.includes(m.type) && (!processingOnly || !isWasher(m.type)));
      if (!cancelled) setMachines(list);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Modal open onClose={onClose} title={current ? `Registrar inicio del ciclo · ${current.name}` : "Elige el equipo"} wide>
      {!current ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            {presetIds?.length ? `La caja ${presetIds.join(", ")} quedará «En proceso» dentro del equipo que elijas.` : "Elige un equipo disponible para iniciar el ciclo."}
          </p>
          {machines === null ? <p className="text-sm text-slate-500">Cargando equipos…</p> : machines.length === 0 ? (
            <Alert tone="amber">No hay equipos disponibles ahora. Revisa «Equipos»: puede que todos estén en proceso o en mantención.</Alert>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {machines.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => setMachineId(m.id)}
                    className="lift w-full rounded-xl border border-l-4 border-slate-200 border-l-emerald-500 bg-slate-50 px-4 py-3 text-left hover:bg-slate-100 active:scale-[.98]"
                  >
                    <span className="block text-sm font-bold text-slate-900">{m.name}</span>
                    <span className="block text-xs text-slate-500">{MACHINE_TYPE_LABELS[m.type].one} · disponible</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-end"><Button variant="secondary" onClick={onClose}>Cancelar</Button></div>
        </div>
      ) : (
        <StartForm
          key={current.id}
          machine={current}
          presetIds={presetIds}
          operator={profile.full_name}
          now={now}
          onBack={machine ? undefined : () => setMachineId(null)}
          onClose={onClose}
          onDone={() => { onDone?.(); onClose(); router.refresh(); }}
          toast={toast}
        />
      )}
    </Modal>
  );
}

function StartForm({ machine, presetIds, operator, now, onBack, onClose, onDone, toast }: {
  machine: MachineOverview;
  presetIds?: string[];
  operator: string;
  now: number | null;
  onBack?: () => void;
  onClose: () => void;
  onDone: () => void;
  toast: ReturnType<typeof useToast>;
}) {
  const supabase = getSupabase();
  const kinds = expectedKinds(machine.type);
  const stageName = isWasher(machine.type) ? "área sucia / lavado" : "armado / en proceso";
  const presets = PROGRAM_PRESETS[machine.type];

  const [candidates, setCandidates] = useState<InstrumentOverview[] | null>(null);
  const [checked, setChecked] = useState<Set<string>>(() => new Set((presetIds ?? []).map((p) => p.toUpperCase())));
  const [extras, setExtras] = useState<InstrumentOverview[]>([]);
  const [programKey, setProgramKey] = useState<string>(presets[0]?.label ?? OTHER);
  const [customProgram, setCustomProgram] = useState("");
  const [duration, setDuration] = useState<string>(String(presets[0]?.minutes ?? 30));
  const [cycleNumber, setCycleNumber] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("instrument_overview").select("*").in("location_kind", kinds).is("in_cycle_id", null)
        .order("is_urgent", { ascending: false }).order("name").limit(200);
      const list = (data ?? []) as InstrumentOverview[];
      // Cajas preseleccionadas que no están en la etapa esperada: se agregan como «por código».
      const missing = (presetIds ?? []).map((p) => p.toUpperCase()).filter((id) => !list.some((c) => c.id === id));
      let more: InstrumentOverview[] = [];
      if (missing.length) {
        const r = await supabase.from("instrument_overview").select("*").in("id", missing);
        more = ((r.data ?? []) as InstrumentOverview[]).filter((b) => !b.in_cycle_id);
      }
      if (cancelled) return;
      setCandidates(list);
      if (more.length) setExtras(more);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pickProgram(key: string) {
    setProgramKey(key);
    const preset = presets.find((p) => p.label === key);
    if (preset) setDuration(String(preset.minutes));
  }

  async function addByCode(raw: string) {
    const code = parseScannedCode(raw);
    if (!CODE_PATTERN.test(code)) return toast.error("Código no válido.");
    if (checked.has(code) || extras.some((e) => e.id === code)) return toast.info(`${code} ya está en la lista.`);
    const { data } = await supabase.from("instrument_overview").select("*").eq("id", code).maybeSingle();
    const box = data as InstrumentOverview | null;
    if (!box) return toast.error(`No existe la caja ${code}.`);
    if (box.in_cycle_id) return toast.error(`${code} ya está dentro de ${box.in_machine_name}.`);
    if (candidates?.some((c) => c.id === code)) setChecked((s) => new Set(s).add(code));
    else setExtras((e) => [...e, box]);
    toast.success(`${code} agregada`);
  }

  const extraIds = new Set(extras.map((e) => e.id));
  const offStage = extras.filter((e) => !e.location_kind || !kinds.includes(e.location_kind));
  const ids = [...new Set([...[...checked].filter((id) => !extraIds.has(id)), ...extraIds])];
  const minutes = Number(duration);
  const durationOk = Number.isInteger(minutes) && minutes >= 1 && minutes <= 720;
  const endText = now !== null && durationOk ? formatClock(now + minutes * 60_000) : null;

  async function submit() {
    if (ids.length === 0) return setError("Selecciona o escanea al menos una caja.");
    if (!cycleNumber.trim()) return setError("Escribe el número de ciclo.");
    if (!durationOk) return setError("La duración debe estar entre 1 y 720 minutos.");
    if (offStage.length > 0 && !confirmed) return setError("Confirma que quieres cargar cajas fuera de la etapa esperada.");
    setLoading(true); setError(null);
    const program = programKey === OTHER ? customProgram.trim() : programKey;
    const { error } = await supabase.rpc("start_cycle", {
      p_machine: machine.id,
      p_instruments: ids,
      p_cycle_number: cycleNumber.trim(),
      p_duration_min: minutes,
      p_program: program || null,
      p_confirm_skip: offStage.length > 0 && confirmed,
    });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`${machine.name}: ciclo ${cycleNumber.trim()} iniciado con ${ids.length} caja(s)`);
    onDone();
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-800">Escanea las cajas que entran al equipo</p>
          <QrScanner onCode={addByCode} />
          <ScanInput onSubmit={addByCode} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-semibold text-slate-800">O selecciona ({stageName})</p>
          <div className="max-h-56 overflow-y-auto rounded-lg ring-1 ring-slate-200">
            {candidates === null ? <p className="p-3 text-sm text-slate-500">Cargando…</p> : candidates.length === 0 ? (
              <p className="p-3 text-sm text-slate-500">No hay cajas en {stageName}.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {candidates.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                      <input type="checkbox" className="h-5 w-5 rounded" checked={checked.has(c.id)}
                        onChange={(e) => setChecked((s) => { const n = new Set(s); if (e.target.checked) n.add(c.id); else n.delete(c.id); return n; })} />
                      <span className="min-w-0 flex-1 text-sm"><span className="font-mono text-xs font-bold text-brand-800">{c.id}</span> {c.name}<span className="block text-xs text-slate-500">{c.location_name}</span></span>
                      {c.is_urgent && <UrgentBadge />}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {extras.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-semibold text-slate-800">Agregadas por código</p>
          <ul className="space-y-1">
            {extras.map((e) => (
              <li key={e.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-sm ring-1 ring-slate-200">
                <span><span className="font-mono text-xs font-bold text-brand-800">{e.id}</span> {e.name} <span className="text-xs text-slate-500">({e.location_name})</span>
                  {e.location_kind && !kinds.includes(e.location_kind) && <Badge tone="amber" className="ml-1">Fuera de etapa</Badge>}</span>
                <button type="button" className="text-xs font-semibold text-red-700" onClick={() => { setExtras((x) => x.filter((y) => y.id !== e.id)); setChecked((s) => { const n = new Set(s); n.delete(e.id); return n; }); }}>Quitar</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Número de ciclo" hint="El que muestra el contador del equipo. No se repite en el mismo equipo.">
          <input value={cycleNumber} onChange={(e) => setCycleNumber(e.target.value)} maxLength={30} autoComplete="off" inputMode="text" className={`${inputClass} font-mono`} placeholder="Ej.: 2045" />
        </Field>
        <Field label="Operador">
          <input value={operator} readOnly aria-readonly className={cn(inputClass, "cursor-not-allowed opacity-80")} />
        </Field>
        <Field label="Programa">
          <select value={programKey} onChange={(e) => pickProgram(e.target.value)} className={inputClass}>
            {presets.map((p) => <option key={p.label} value={p.label}>{p.label}</option>)}
            <option value={OTHER}>Otro programa…</option>
          </select>
        </Field>
        <Field label="Duración estimada (minutos)" hint={durationOk ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : "Entre 1 y 720"}>
          <input type="number" inputMode="numeric" min={1} max={720} value={duration} onChange={(e) => setDuration(e.target.value)} className={`${inputClass} tabular-nums`} />
        </Field>
      </div>
      {programKey === OTHER && (
        <Field label="Nombre del programa (opcional)">
          <input value={customProgram} onChange={(e) => setCustomProgram(e.target.value)} maxLength={80} className={inputClass} placeholder="Ej.: Instrumental delicado" />
        </Field>
      )}

      {endText && (
        <p className="rounded-lg bg-sky-500/10 px-3 py-2 text-sm text-sky-800 ring-1 ring-sky-500/25">
          Si inicias ahora, el término estimado es a las <strong>{endText}</strong>. Al cumplirse el tiempo se te pedirá confirmar el resultado; las cajas no se liberan solas.
        </p>
      )}
      {offStage.length > 0 && (
        <label className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-900 ring-1 ring-amber-500/30">
          <input type="checkbox" className="mt-0.5 h-5 w-5 rounded" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          Hay {offStage.length} caja(s) que no están en {stageName}. Confirmo cargarlas igualmente (quedará marcado como salto de etapa).
        </label>
      )}
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-700">{ids.length} caja(s) seleccionadas</span>
        <div className="flex gap-2">
          {onBack && <Button variant="ghost" onClick={onBack}>Cambiar equipo</Button>}
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={submit} loading={loading}>Iniciar ciclo</Button>
        </div>
      </div>
    </div>
  );
}

