"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "./app-context";
import { useToast } from "./toast";
import { Alert, Button, inputClass } from "./ui";
import { friendlyError } from "@/lib/errors";
import { isStaff } from "@/lib/flow";
import { getSupabase } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import type { InstrumentOverview } from "@/lib/types";

/**
 * Evaluación de una caja retenida por un incidente de equipo: reprocesar (vuelve a armado, o a área sucia si
 * ya estaba en pabellón, como urgente) o liberarla sin reprocesar con una justificación. Queda en el historial.
 */
export function HeldBoxActions({ boxId, onDone }: { boxId: string; onDone?: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [releasing, setReleasing] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"reprocess" | "release" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(reprocess: boolean) {
    setBusy(reprocess ? "reprocess" : "release"); setError(null);
    const { error } = await getSupabase().rpc("release_held_box", {
      p_instrument: boxId, p_reprocess: reprocess, p_notes: note.trim() || null,
    });
    setBusy(null);
    if (error) return setError(friendlyError(error));
    toast.success(reprocess ? `${boxId} enviada a reprocesar (urgente)` : `${boxId} liberada sin reprocesar`);
    setReleasing(false); setNote("");
    router.refresh();
    onDone?.();
  }

  return (
    <div className="space-y-2">
      {!releasing ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="danger" loading={busy === "reprocess"} onClick={() => void run(true)}>Reprocesar</Button>
          <Button size="sm" variant="secondary" onClick={() => setReleasing(true)}>Liberar sin reprocesar…</Button>
        </div>
      ) : (
        <div className="space-y-2">
          <input
            value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={inputClass} autoFocus
            placeholder="Justificación (obligatoria). Ej.: control repetido negativo" aria-label="Justificación"
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={busy === "release"} disabled={note.trim().length < 3} onClick={() => void run(false)}>Liberar caja</Button>
            <Button size="sm" variant="ghost" onClick={() => { setReleasing(false); setError(null); }}>Cancelar</Button>
          </div>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}

type HeldFields = Pick<InstrumentOverview, "id" | "held_incident_id" | "held_at" | "held_reason" | "held_machine_name">;

/** Aviso rojo en la ficha de una caja retenida. `actions` muestra los botones de evaluación (solo esterilización/admin). */
export function HeldBoxNotice({ box, actions = true }: { box: HeldFields; actions?: boolean }) {
  const { profile } = useApp();
  if (!box.held_incident_id) return null;
  return (
    <div className="mb-4 space-y-2 rounded-xl border-2 border-red-500 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
      <p>
        <strong>Retenida por incidente</strong>
        {box.held_machine_name && <> en {box.held_machine_name}</>} · {formatDateTime(box.held_at)}
        {box.held_reason && <> · «{box.held_reason}»</>}
      </p>
      <p className="text-xs text-red-700">No puede ir a central estéril, bodega estéril de pabellón ni a pabellón hasta que esterilización la evalúe.</p>
      {actions && isStaff(profile.role) && <HeldBoxActions boxId={box.id} />}
      {actions && !isStaff(profile.role) && <p className="text-xs font-semibold">Avisa a esterilización para que la evalúe.</p>}
      {!actions && <Link href={`/inventario/${encodeURIComponent(box.id)}`} className="text-xs font-semibold underline">Abrir ficha para evaluarla</Link>}
    </div>
  );
}
