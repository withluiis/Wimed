"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { HeldBoxActions } from "./held-box-notice";
import { Modal } from "./modal";
import { useToast } from "./toast";
import { Alert, Button, Field, HeldBadge, UrgentBadge, inputClass } from "./ui";
import { friendlyError } from "@/lib/errors";
import { INCIDENT_KIND_LABELS, INCIDENT_OUTCOME_LABELS } from "@/lib/labels";
import { getSupabase } from "@/lib/supabase/client";
import { cn, formatDateTime } from "@/lib/utils";
import type { IncidentKind, IncidentOutcome, MachineOverview } from "@/lib/types";

interface CycleOption { id: string; cycle_number: string | null; status: string; started_at: string; ended_at: string | null }

const KINDS = Object.keys(INCIDENT_KIND_LABELS) as IncidentKind[];
const OUTCOMES = Object.keys(INCIDENT_OUTCOME_LABELS) as IncidentOutcome[];

/* ------------------------------------------------------------- reportar */
/**
 * Abre un incidente sobre un equipo: queda bloqueado hasta la evaluación. Si se indica un ciclo ya terminado,
 * se pueden retener sus cajas que siguen en central estéril o pabellón. Un ciclo en curso se anula.
 */
export function ReportIncidentDialog({ machine, onClose }: { machine: MachineOverview; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [kind, setKind] = useState<IncidentKind>("mechanical");
  const [description, setDescription] = useState("");
  const [cycleId, setCycleId] = useState("");
  const [hold, setHold] = useState(true);
  const [cycles, setCycles] = useState<CycleOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const running = machine.status === "in_use";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await getSupabase().from("machine_cycles")
        .select("id, cycle_number, status, started_at, ended_at")
        .eq("machine_id", machine.id).in("status", ["completed", "failed"])
        .order("started_at", { ascending: false }).limit(8);
      if (!cancelled) setCycles((data ?? []) as CycleOption[]);
    })();
    return () => { cancelled = true; };
  }, [machine.id]);

  async function submit() {
    if (description.trim().length < 3) return setError("Describe qué pasó (mínimo 3 letras). No escribas datos de pacientes.");
    setLoading(true); setError(null);
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc("open_incident", {
      p_machine: machine.id, p_kind: kind, p_description: description.trim(),
      p_cycle: cycleId || null, p_hold_boxes: cycleId ? hold : false,
    });
    if (error) { setLoading(false); return setError(friendlyError(error)); }
    let held = 0;
    if (typeof data === "string") {
      const res = await supabase.from("machine_incidents").select("held_count").eq("id", data).maybeSingle();
      held = Number((res.data as { held_count?: number } | null)?.held_count ?? 0);
    }
    setLoading(false);
    toast.alert(`${machine.name} bloqueado por incidente.${held > 0 ? ` ${held} caja${held === 1 ? "" : "s"} retenida${held === 1 ? "" : "s"}.` : ""}`);
    onClose();
    router.refresh();
  }

  return (
    <Modal open onClose={onClose} title={`Reportar incidente · ${machine.name}`}>
      <div className="space-y-4">
        <Alert tone="amber">El equipo quedará <strong>bloqueado</strong> y no se podrán iniciar ciclos hasta que esterilización lo evalúe.</Alert>
        {running && (
          <Alert tone="red">
            Tiene un ciclo en curso{machine.cycle_number ? ` (N° ${machine.cycle_number})` : ""}: se <strong>anulará</strong> y sus {machine.items_count} caja(s) volverán a armado como urgentes.
          </Alert>
        )}
        <Field label="¿Qué ocurrió?">
          <select value={kind} onChange={(e) => setKind(e.target.value as IncidentKind)} className={inputClass}>
            {KINDS.map((k) => <option key={k} value={k}>{INCIDENT_KIND_LABELS[k]}</option>)}
          </select>
        </Field>
        <Field label="Descripción" hint="Sin datos de pacientes.">
          <textarea
            value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} className={inputClass}
            placeholder="Ej.: indicador biológico positivo en el ciclo de la mañana"
          />
        </Field>
        {!running && (
          <Field label="Ciclo afectado (opcional)" hint="Si el problema se detectó después de terminar un ciclo, elígelo para poder retener sus cajas.">
            <select value={cycleId} onChange={(e) => setCycleId(e.target.value)} className={inputClass} disabled={cycles === null}>
              <option value="">Ninguno · falla del equipo</option>
              {(cycles ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.cycle_number ? `Ciclo N° ${c.cycle_number}` : "Ciclo sin número"} · {formatDateTime(c.started_at)}{c.status === "failed" ? " · fallido" : ""}
                </option>
              ))}
            </select>
          </Field>
        )}
        {cycleId && (
          <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-2", hold ? "bg-red-50 ring-red-500" : "ring-slate-200")}>
            <input type="checkbox" checked={hold} onChange={(e) => setHold(e.target.checked)} className="mt-0.5 h-5 w-5 rounded text-red-600" />
            <span className="text-sm text-slate-800">
              <strong>Retener las cajas de ese ciclo</strong> que siguen en central estéril, bodega estéril o pabellón, hasta evaluarlas.
            </span>
          </label>
        )}
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button variant="danger" onClick={submit} loading={loading}>Bloquear equipo y abrir incidente</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------- evaluar */
interface HeldRow { id: string; name: string; location_name: string | null; is_urgent: boolean }

/** Evaluación posterior: resuelve cada caja retenida y cierra el incidente indicando cómo queda el equipo. */
export function EvaluateIncidentDialog({ machine, onClose }: { machine: MachineOverview; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [boxes, setBoxes] = useState<HeldRow[] | null>(null);
  const [reload, setReload] = useState(0);
  const [outcome, setOutcome] = useState<IncidentOutcome | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!machine.incident_id) return;
    let cancelled = false;
    (async () => {
      const { data } = await getSupabase().from("instrument_overview")
        .select("id, name, location_name, is_urgent").eq("held_incident_id", machine.incident_id).order("id");
      if (!cancelled) setBoxes((data ?? []) as HeldRow[]);
    })();
    return () => { cancelled = true; };
  }, [machine.incident_id, reload]);

  const pending = boxes?.length ?? 0;
  const canClose = boxes !== null && pending === 0 && outcome !== null && notes.trim().length >= 3;

  async function submit() {
    if (!machine.incident_id || !outcome) return;
    setLoading(true); setError(null);
    const { error } = await getSupabase().rpc("resolve_incident", { p_incident: machine.incident_id, p_outcome: outcome, p_notes: notes.trim() });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`Incidente cerrado · ${machine.name}: ${INCIDENT_OUTCOME_LABELS[outcome].label.toLowerCase()}`);
    onClose();
    router.refresh();
  }

  return (
    <Modal open onClose={onClose} title={`Evaluar incidente · ${machine.name}`} wide>
      <div className="space-y-4">
        <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900 ring-1 ring-red-500/40">
          <p className="font-bold">{machine.incident_kind ? INCIDENT_KIND_LABELS[machine.incident_kind] : "Incidente"}</p>
          {machine.incident_description && <p className="mt-0.5">«{machine.incident_description}»</p>}
          <p className="mt-1 text-xs text-red-700">Abierto {formatDateTime(machine.incident_opened_at)}{machine.incident_opened_by ? ` por ${machine.incident_opened_by}` : ""}</p>
        </div>

        <section aria-labelledby="held-h">
          <h3 id="held-h" className="mb-2 text-sm font-bold text-slate-800">
            Cajas retenidas {boxes !== null && <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-xs tabular-nums text-red-700">{pending}</span>}
          </h3>
          {boxes === null ? <p className="text-sm text-slate-500">Cargando…</p> : pending === 0 ? (
            <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-500/25">No quedan cajas retenidas por evaluar.</p>
          ) : (
            <ul className="space-y-2">
              {boxes.map((b) => (
                <li key={b.id} className="rounded-xl p-3 ring-1 ring-red-500/30">
                  <p className="flex flex-wrap items-center gap-1.5 text-sm">
                    <span className="font-mono text-xs font-bold text-brand-800">{b.id}</span>
                    <span className="font-semibold text-slate-900">{b.name}</span>
                    <HeldBadge />{b.is_urgent && <UrgentBadge />}
                  </p>
                  <p className="mb-2 text-xs text-slate-500">{b.location_name ?? "Sin ubicación"}</p>
                  <HeldBoxActions boxId={b.id} onDone={() => setReload((n) => n + 1)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="out-h" className="space-y-2">
          <h3 id="out-h" className="text-sm font-bold text-slate-800">¿Cómo queda el equipo?</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {OUTCOMES.map((o) => {
              const meta = INCIDENT_OUTCOME_LABELS[o];
              return (
                <button
                  key={o} type="button" onClick={() => setOutcome(o)} aria-pressed={outcome === o}
                  className={cn("rounded-xl border-2 px-3 py-3 text-left", outcome === o ? "border-brand-600 bg-brand-500/10" : "border-slate-200")}
                >
                  <span className="block text-sm font-bold text-slate-900">{meta.label}</span>
                  <span className="block text-xs text-slate-600">{meta.hint}</span>
                </button>
              );
            })}
          </div>
        </section>

        <Field label="Resultado de la evaluación" hint="Queda registrado con tu nombre y la hora. Sin datos de pacientes.">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={3} className={inputClass} placeholder="Ej.: repetido el control biológico, resultado negativo" />
        </Field>
        {pending > 0 && <Alert tone="amber">Primero reprocesa o libera las {pending} caja(s) retenida(s) para poder cerrar el incidente.</Alert>}
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cerrar ventana</Button>
          <Button onClick={submit} loading={loading} disabled={!canClose}>Cerrar incidente</Button>
        </div>
      </div>
    </Modal>
  );
}
