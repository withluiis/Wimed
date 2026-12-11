"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import type { AppLocation } from "@/lib/types";
import { useApp } from "./app-context";
import { DestinationPicker } from "./destination-picker";
import { Modal } from "./modal";
import { Alert, Button, Field, inputClass } from "./ui";
import { useToast } from "./toast";

/** Corrige el ÚLTIMO movimiento de una caja (queda registrado quién y por qué; el error original no se borra). */
export function CorrectMovementDialog({ open, onClose, movementId, boxLabel, wrongLocationId, wrongLocationName, onDone }: {
  open: boolean;
  onClose: () => void;
  movementId: string;
  boxLabel: string;
  wrongLocationId: string | null;
  wrongLocationName: string | null;
  onDone?: (dest: AppLocation) => void;
}) {
  const { profile, locations } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [dest, setDest] = useState<AppLocation | null>(null);
  const [reason, setReason] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!dest) return setError("Elige el lugar correcto.");
    if (reason.trim().length < 3) return setError("Escribe el motivo de la corrección.");
    setLoading(true);
    setError(null);
    const { error } = await getSupabase().rpc("correct_movement", {
      p_movement: movementId,
      p_location: dest.id,
      p_reason: reason.trim(),
      p_urgent: dest.kind === "dirty" ? urgent : null,
    });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`Corregido: ${boxLabel} → ${dest.name}`);
    onDone?.(dest);
    onClose();
    router.refresh();
  }

  return (
    <Modal open={open} onClose={onClose} title="Corregir lugar equivocado">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          <span className="font-semibold text-slate-900">{boxLabel}</span> quedó registrada en{" "}
          <span className="font-semibold text-red-700">{wrongLocationName ?? "—"}</span>. ¿Dónde debería estar?
        </p>
        <DestinationPicker locations={locations} role={profile.role} currentId={wrongLocationId} selectedId={dest?.id} onPick={setDest} exclude={["external_out"]} />
        {dest?.kind === "dirty" && (
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="h-5 w-5 rounded text-red-600" />
            Reproceso urgente
          </label>
        )}
        <Field label="Motivo de la corrección" hint="No escribas datos de pacientes.">
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={inputClass} placeholder="Ej.: se escaneó en el pabellón equivocado" />
        </Field>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={submit} loading={loading}>Guardar corrección</Button>
        </div>
      </div>
    </Modal>
  );
}
