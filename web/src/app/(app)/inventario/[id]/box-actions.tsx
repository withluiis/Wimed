"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { CorrectMovementDialog } from "@/components/correct-dialog";
import { DestinationPicker } from "@/components/destination-picker";
import { BoltIcon, CheckIcon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { StartCycleDialog } from "@/components/start-cycle-dialog";
import { useToast } from "@/components/toast";
import { Alert, Button, Field, inputClass } from "@/components/ui";
import { errorToken, friendlyError } from "@/lib/errors";
import { isExpectedTransition, isStaff } from "@/lib/flow";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { AppLocation, InstrumentOverview, MovementRow } from "@/lib/types";

type Dialog = null | "move" | "urgent" | "edit" | "correct";

export function BoxActions({ box, latestMove }: { box: InstrumentOverview; latestMove: MovementRow | null }) {
  const { profile, locations } = useApp();
  const router = useRouter();
  const toast = useToast();
  const supabase = getSupabase();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [startCycle, setStartCycle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // mover
  const [dest, setDest] = useState<AppLocation | null>(null);
  const [urgent, setUrgent] = useState(false);
  const [notes, setNotes] = useState("");
  const [skipError, setSkipError] = useState(false);
  // urgencia
  const [reason, setReason] = useState("");
  // editar
  const [name, setName] = useState(box.name);
  const [specialty, setSpecialty] = useState(box.specialty ?? "");
  const [expected, setExpected] = useState(box.pieces_expected);
  const [actual, setActual] = useState(box.pieces_actual);
  const [operational, setOperational] = useState(box.is_operational);
  const [editNotes, setEditNotes] = useState(box.notes ?? "");

  const reprocess = ["dirty", "washing", "assembling", "processing"].includes(box.status);
  const locked = box.status === "returned" || Boolean(box.in_cycle_id);
  const canCorrect = latestMove?.action === "move" && !latestMove.was_corrected;
  const outOfSeq = dest ? !isExpectedTransition(box.location_kind, dest.kind) : false;

  const close = () => { setDialog(null); setError(null); setDest(null); setSkipError(false); setUrgent(false); setNotes(""); setReason(""); };
  const done = (msg: string) => { toast.success(msg); close(); router.refresh(); };

  async function move(confirmSkip: boolean) {
    if (!dest) return;
    setLoading(true); setError(null);
    const { error } = await supabase.rpc("register_movement", {
      p_instrument: box.id, p_to_location: dest.id, p_urgent: dest.kind === "dirty" ? urgent : null,
      p_notes: notes.trim() || null, p_confirm_skip: confirmSkip,
    });
    setLoading(false);
    if (error) {
      if (errorToken(error) === "OUT_OF_SEQUENCE") setSkipError(true);
      setError(friendlyError(error));
      return;
    }
    done(`${box.id} → ${dest.name}`);
  }

  async function setUrgentFlag(value: boolean) {
    setLoading(true); setError(null);
    const { error } = await supabase.rpc("set_urgent", { p_instrument: box.id, p_urgent: value, p_reason: reason.trim() || null });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    done(value ? "Marcada como reproceso URGENTE" : "Urgencia retirada");
  }

  async function saveEdit() {
    setLoading(true); setError(null);
    const { error } = await supabase.rpc("update_instrument", {
      p_id: box.id, p_name: name, p_specialty: specialty || null, p_pieces_expected: expected,
      p_pieces_actual: actual, p_is_operational: operational, p_notes: editNotes || null,
    });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    done("Datos guardados");
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setDialog("move")} disabled={locked}>Mover caja</Button>
        {reprocess && !box.is_urgent && <Button variant="danger" onClick={() => setDialog("urgent")}><BoltIcon /> Marcar urgente</Button>}
        {reprocess && box.is_urgent && <Button variant="secondary" onClick={() => setUrgentFlag(false)} loading={loading}>Quitar urgencia</Button>}
        {canCorrect && <Button variant="secondary" onClick={() => setDialog("correct")}>Corregir último movimiento</Button>}
        {isStaff(profile.role) && <Button variant="secondary" onClick={() => setDialog("edit")}>Editar datos</Button>}
      </div>
      {locked && <p className="mt-2 text-xs text-slate-500">{box.status === "returned" ? "La caja fue devuelta al proveedor." : "Está dentro de un equipo: finaliza el ciclo o retírala desde «Equipos»."}</p>}

      <Modal open={dialog === "move"} onClose={close} title={`Mover ${box.id}`}>
        <div className="space-y-4">
          <DestinationPicker locations={locations} role={profile.role} currentId={box.current_location_id} selectedId={dest?.id} onPick={(l) => { setDest(l); setSkipError(false); setError(null); }} exclude={["external_out"]} />
          {dest?.kind === "dirty" && (
            <label className={cn("flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-2", urgent ? "bg-red-50 ring-red-500" : "ring-slate-200")}>
              <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="h-6 w-6 rounded text-red-600" />
              <span className="text-sm font-bold text-red-700">¿Necesita reproceso URGENTE?</span>
            </label>
          )}
          {dest && <Field label="Nota (opcional)" hint="No escribas datos de pacientes."><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={inputClass} /></Field>}
          {(outOfSeq || skipError) && <Alert tone="amber"><strong>Salto de etapa.</strong> Confirma solo si corresponde.</Alert>}
          {error && !skipError && <Alert>{error}</Alert>}
          {dest?.kind === "processing" && (
            <>
              <Alert tone="blue">«En proceso» se registra dentro de un equipo: elige el autoclave o STERRAD e indica el ciclo.</Alert>
              <Button size="lg" className="w-full" onClick={() => { setStartCycle(true); close(); }}>Elegir equipo e iniciar ciclo</Button>
            </>
          )}
          {dest && dest.kind !== "processing" && <Button size="lg" className="w-full" variant={outOfSeq || skipError ? "danger" : "success"} loading={loading} onClick={() => move(outOfSeq || skipError)}><CheckIcon /> {outOfSeq || skipError ? "Confirmar salto y registrar" : `Registrar en ${dest.name}`}</Button>}
        </div>
      </Modal>

      <Modal open={dialog === "urgent"} onClose={close} title="Reproceso urgente">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Quedará destacada en el panel para todo el equipo hasta que vuelva a estar estéril.</p>
          <Field label="Motivo (opcional)" hint="No escribas datos de pacientes."><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={inputClass} placeholder="Ej.: cirugía programada hoy 15:00" /></Field>
          {error && <Alert>{error}</Alert>}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={close}>Cancelar</Button><Button variant="danger" loading={loading} onClick={() => setUrgentFlag(true)}>Marcar URGENTE</Button></div>
        </div>
      </Modal>

      <Modal open={dialog === "edit"} onClose={close} title={`Editar ${box.id}`}>
        <div className="space-y-3">
          <Field label="Nombre"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={160} className={inputClass} /></Field>
          <Field label="Especialidad"><input value={specialty} onChange={(e) => setSpecialty(e.target.value)} maxLength={80} className={inputClass} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Piezas esperadas"><input type="number" min={0} value={expected} onChange={(e) => setExpected(Math.max(0, Number(e.target.value)))} className={inputClass} /></Field>
            <Field label="Piezas reales"><input type="number" min={0} value={actual} onChange={(e) => setActual(Math.max(0, Number(e.target.value)))} className={inputClass} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800"><input type="checkbox" checked={operational} onChange={(e) => setOperational(e.target.checked)} className="h-5 w-5 rounded" /> Caja operativa (completa y utilizable)</label>
          <Field label="Notas"><input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} maxLength={500} className={inputClass} /></Field>
          {error && <Alert>{error}</Alert>}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={close}>Cancelar</Button><Button loading={loading} onClick={saveEdit}>Guardar</Button></div>
        </div>
      </Modal>

      {dialog === "correct" && latestMove && (
        <CorrectMovementDialog
          open onClose={close} movementId={latestMove.id} boxLabel={`${box.id} · ${box.name}`}
          wrongLocationId={latestMove.to_location_id} wrongLocationName={latestMove.to_location_name}
        />
      )}
      {startCycle && <StartCycleDialog processingOnly presetIds={[box.id]} onClose={() => setStartCycle(false)} />}
    </>
  );
}
