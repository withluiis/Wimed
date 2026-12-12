"use client";
import { useRef, useState } from "react";
import { useApp } from "@/components/app-context";
import { BoxSummary } from "@/components/box-summary";
import { HeldBoxNotice } from "@/components/held-box-notice";
import { CorrectMovementDialog } from "@/components/correct-dialog";
import { DestinationPicker } from "@/components/destination-picker";
import { QrScanner } from "@/components/qr-scanner";
import { StartCycleDialog } from "@/components/start-cycle-dialog";
import { ScanInput } from "@/components/scan-input";
import { useToast } from "@/components/toast";
import { Alert, Button, Card, Field, inputClass } from "@/components/ui";
import { CheckIcon, XIcon } from "@/components/icons";
import { CODE_PATTERN, parseScannedCode } from "@/lib/code";
import { errorToken, friendlyError } from "@/lib/errors";
import { isExpectedTransition } from "@/lib/flow";
import { getSupabase } from "@/lib/supabase/client";
import { cn, sanitizeSearch } from "@/lib/utils";
import type { AppLocation, InstrumentOverview } from "@/lib/types";

interface LogEntry {
  key: number;
  ok: boolean;
  code: string;
  text: string;
  time: string;
  movementId?: string;
  boxLabel?: string;
  toId?: string;
  toName?: string;
  retry?: { box: InstrumentOverview; dest: AppLocation };
}

const nowText = () => new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", timeZone: "America/Santiago" });

export function ScanClient() {
  const { profile, locations } = useApp();
  const supabase = getSupabase();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"single" | "batch">("single");
  const [fixedDest, setFixedDest] = useState<AppLocation | null>(null);
  const [selected, setSelected] = useState<InstrumentOverview | null>(null);
  const [candidates, setCandidates] = useState<InstrumentOverview[]>([]);
  const [pendingDest, setPendingDest] = useState<AppLocation | null>(null);
  const [urgent, setUrgent] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [correcting, setCorrecting] = useState<LogEntry | null>(null);
  const [skipError, setSkipError] = useState(false);
  // «En proceso» siempre pasa por un equipo: se abre el registro de inicio de ciclo.
  const [cycleFor, setCycleFor] = useState<{ ids: string[] } | null>(null);

  const addLog = (e: Omit<LogEntry, "key" | "time">) => {
    setLog((l) => [{ ...e, key: Date.now() + Math.random(), time: nowText() }, ...l].slice(0, 25));
  };

  async function findBoxes(raw: string): Promise<InstrumentOverview[]> {
    const code = parseScannedCode(raw);
    if (CODE_PATTERN.test(code)) {
      const { data } = await supabase.from("instrument_overview").select("*").eq("id", code).maybeSingle();
      if (data) return [data as InstrumentOverview];
    }
    const q = sanitizeSearch(raw);
    if (q.length < 2) return [];
    const { data } = await supabase
      .from("instrument_overview").select("*").or(`id.ilike.%${q}%,name.ilike.%${q}%`).order("name").limit(8);
    return (data ?? []) as InstrumentOverview[];
  }

  async function doMove(box: InstrumentOverview, dest: AppLocation, confirmSkip: boolean): Promise<boolean> {
    const { data, error } = await supabase.rpc("register_movement", {
      p_instrument: box.id,
      p_to_location: dest.id,
      p_urgent: dest.kind === "dirty" ? urgent : null,
      p_notes: notes.trim() || null,
      p_confirm_skip: confirmSkip,
    });
    if (error) {
      if (errorToken(error) === "OUT_OF_SEQUENCE" && !confirmSkip) {
        if (mode === "batch") {
          addLog({ ok: false, code: box.id, text: `${box.name}: salto de etapa (${box.location_name} → ${dest.name}).`, retry: { box, dest } });
        } else {
          setSkipError(true);
        }
        return false;
      }
      const msg = friendlyError(error);
      addLog({ ok: false, code: box.id, text: `${box.name}: ${msg}` });
      toast.error(`${box.id}: ${msg}`);
      return false;
    }
    addLog({
      ok: true, code: box.id, boxLabel: `${box.id} · ${box.name}`, movementId: data as string, toId: dest.id, toName: dest.name,
      text: `${box.name} → ${dest.name}${dest.kind === "dirty" && urgent ? " (URGENTE)" : ""}`,
    });
    toast.success(`${box.id} → ${dest.name}`);
    return true;
  }

  async function pick(box: InstrumentOverview) {
    setCandidates([]);
    setSkipError(false);
    if (mode === "batch") {
      if (!fixedDest) return toast.error("Primero elige el destino de este grupo de cajas.");
      await doMove(box, fixedDest, false);
      return;
    }
    setSelected(box);
    setPendingDest(null);
  }

  async function handleInput(raw: string) {
    if (busy) return;
    setBusy(true);
    try {
      const found = await findBoxes(raw);
      if (found.length === 0) {
        addLog({ ok: false, code: raw, text: "No se encontró ninguna caja con ese código o nombre." });
        toast.error("No se encontró esa caja. Revisa el código o búscala por nombre.");
      } else if (found.length > 1) {
        setSelected(null);
        setCandidates(found);
      } else {
        await pick(found[0]);
      }
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function confirmSingle(confirmSkip: boolean) {
    if (!selected || !pendingDest) return;
    setBusy(true);
    const ok = await doMove(selected, pendingDest, confirmSkip);
    setBusy(false);
    if (ok) {
      setSelected(null);
      setPendingDest(null);
      setNotes("");
      setUrgent(false);
      setSkipError(false);
      inputRef.current?.focus();
    }
  }

  const outOfSeq = selected && pendingDest ? !isExpectedTransition(selected.location_kind, pendingDest.kind) : false;
  const showUrgent = (mode === "batch" ? fixedDest?.kind : pendingDest?.kind) === "dirty";

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-200/70 p-1">
          {([["single", "Una caja a la vez"], ["batch", "Varias cajas al mismo destino"]] as const).map(([m, label]) => (
            <button
              key={m} type="button"
              onClick={() => { setMode(m); setSelected(null); setPendingDest(null); setCandidates([]); setSkipError(false); }}
              className={cn("rounded-lg px-3 py-2 text-sm font-semibold transition", mode === m ? "bg-brand-600 text-white shadow-sm" : "text-slate-600")}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "batch" && (
          <Card className="space-y-3 p-4">
            <p className="text-sm font-semibold text-slate-800">1 · Elige el destino. Luego cada caja escaneada se registra ahí al instante.</p>
            <DestinationPicker
              locations={locations} role={profile.role} selectedId={fixedDest?.id} exclude={["external_out"]}
              onPick={(l) => { if (l.kind === "processing") { setFixedDest(null); setCycleFor({ ids: [] }); } else setFixedDest(l); }}
            />
            {fixedDest && (
              <Alert tone="blue">Destino activo: <strong>{fixedDest.name}</strong>. Escanea las cajas una tras otra.</Alert>
            )}
          </Card>
        )}

        <Card className="space-y-3 p-4">
          <p className="text-sm font-semibold text-slate-800">{mode === "batch" ? "2 · Escanea las cajas" : "1 · Identifica la caja"}</p>
          <QrScanner onCode={handleInput} />
          <ScanInput inputRef={inputRef} onSubmit={handleInput} disabled={busy} />
          <p className="text-xs text-slate-500">
            Pistola lectora: apunta al código y listo (envía Enter solo). Si no lee, escribe el código (ej. WIM-C001) o parte del nombre.
          </p>
        </Card>

        {candidates.length > 0 && (
          <Card className="p-4">
            <p className="mb-2 text-sm font-semibold text-slate-800">Varias coincidencias: elige la caja</p>
            <ul className="divide-y divide-slate-100">
              {candidates.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => pick(c)} className="w-full py-2.5 text-left hover:bg-slate-50">
                    <span className="font-mono text-sm font-bold text-brand-800">{c.id}</span>{" "}
                    <span className="font-medium text-slate-900">{c.name}</span>
                    <span className="block text-xs text-slate-500">{c.location_name ?? "Sin ubicación"}{c.specialty ? ` · ${c.specialty}` : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {mode === "single" && selected && (
          <Card className="space-y-4 p-4">
            <BoxSummary
              box={selected}
              actions={<Button variant="ghost" size="sm" onClick={() => { setSelected(null); setPendingDest(null); }}><XIcon width={16} height={16} /> Quitar</Button>}
            />
            <HeldBoxNotice box={selected} actions={false} />
            <div>
              <p className="mb-2 text-sm font-semibold text-slate-800">2 · ¿A dónde la llevas?</p>
              <DestinationPicker
                locations={locations} role={profile.role} currentId={selected.current_location_id}
                selectedId={pendingDest?.id} onPick={(l) => { setPendingDest(l); setSkipError(false); }} exclude={["external_out"]}
              />
            </div>

            {pendingDest && (
              <div className="space-y-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                <p className="text-sm text-slate-700">
                  <strong className="text-slate-900">{selected.id}</strong>: {selected.location_name ?? "—"} <span aria-hidden>→</span> <strong className="text-brand-800">{pendingDest.name}</strong>
                </p>
                {showUrgent && (
                  <label className={cn("flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-2", urgent ? "bg-red-50 ring-red-500" : "bg-card ring-slate-200")}>
                    <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="h-6 w-6 rounded text-red-600" />
                    <span>
                      <span className="block text-sm font-bold text-red-700">¿Necesita reproceso URGENTE?</span>
                      <span className="block text-xs text-slate-600">Aparecerá destacada en el panel para todo el equipo.</span>
                    </span>
                  </label>
                )}
                <Field label="Nota (opcional)" hint="No escribas datos de pacientes.">
                  <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={inputClass} />
                </Field>
                {(outOfSeq || skipError) && (
                  <Alert tone="amber">
                    <strong>Salto de etapa:</strong> el flujo normal es sucia → lavado → armado → en proceso → estéril → pabellón. Confirma solo si corresponde.
                  </Alert>
                )}
                {pendingDest.kind === "processing" ? (
                  <>
                    <Alert tone="blue">«En proceso» se registra dentro de un equipo: elige el autoclave o STERRAD e indica el ciclo.</Alert>
                    <Button size="lg" className="w-full" onClick={() => setCycleFor({ ids: [selected.id] })}>
                      Elegir equipo e iniciar ciclo
                    </Button>
                  </>
                ) : (
                  <Button size="lg" className="w-full" loading={busy} variant={outOfSeq || skipError ? "danger" : "success"} onClick={() => confirmSingle(outOfSeq || skipError)}>
                    <CheckIcon /> {outOfSeq || skipError ? "Confirmar salto y registrar" : "Registrar movimiento"}
                  </Button>
                )}
              </div>
            )}
          </Card>
        )}

        {mode === "batch" && fixedDest && (
          <Card className="space-y-3 p-4">
            {showUrgent && (
              <label className={cn("flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-2", urgent ? "bg-red-50 ring-red-500" : "bg-card ring-slate-200")}>
                <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="h-6 w-6 rounded text-red-600" />
                <span className="text-sm font-bold text-red-700">Marcar TODAS las que escanee como reproceso URGENTE</span>
              </label>
            )}
            <Field label="Nota para estas cajas (opcional)">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={inputClass} />
            </Field>
          </Card>
        )}
      </div>

      <aside>
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold text-slate-800">Esta sesión</h2>
          {log.length === 0 ? (
            <p className="text-sm text-slate-500">Aquí verás cada movimiento que registres.</p>
          ) : (
            <ul className="space-y-2">
              {log.map((e) => (
                <li key={e.key} className={cn("rounded-lg px-3 py-2 text-sm ring-1", e.ok ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-red-50 text-red-900 ring-red-200")}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium">{e.ok ? "✓" : "✕"} {e.text}</span>
                    <span className="shrink-0 text-xs opacity-70">{e.time}</span>
                  </div>
                  <div className="mt-1 flex gap-3">
                    {e.ok && e.movementId && (
                      <button type="button" onClick={() => setCorrecting(e)} className="text-xs font-semibold underline">¿Lugar equivocado? Corregir</button>
                    )}
                    {e.retry && (
                      <button
                        type="button" className="text-xs font-semibold underline"
                        onClick={async () => { const ok = await doMove(e.retry!.box, e.retry!.dest, true); if (ok) setLog((l) => l.filter((x) => x.key !== e.key)); }}
                      >
                        Confirmar salto
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </aside>

      {cycleFor && (
        <StartCycleDialog
          processingOnly
          presetIds={cycleFor.ids}
          onClose={() => setCycleFor(null)}
          onDone={() => {
            addLog({ ok: true, code: cycleFor.ids[0] ?? "ciclo", text: cycleFor.ids.length ? `${cycleFor.ids.join(", ")} → En proceso (ciclo iniciado)` : "Ciclo iniciado" });
            setSelected(null); setPendingDest(null); setNotes(""); setUrgent(false);
          }}
        />
      )}

      {correcting?.movementId && (
        <CorrectMovementDialog
          open
          onClose={() => setCorrecting(null)}
          movementId={correcting.movementId}
          boxLabel={correcting.boxLabel ?? correcting.code}
          wrongLocationId={correcting.toId ?? null}
          wrongLocationName={correcting.toName ?? null}
          onDone={(dest) => setLog((l) => l.map((x) => (x.key === correcting.key
            ? { ...x, movementId: undefined, text: `${x.boxLabel} corregida → ${dest.name}` } : x)))}
        />
      )}
    </div>
  );
}
