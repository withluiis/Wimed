"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, Field, HeldBadge, StatusBadge, UrgentBadge, inputClass } from "@/components/ui";
import { Modal } from "@/components/modal";
import { friendlyError } from "@/lib/errors";
import { getSupabase } from "@/lib/supabase/client";
import type { InstrumentOverview } from "@/lib/types";

export function ProviderBoxes({ boxes, canReturn }: { boxes: InstrumentOverview[]; canReturn: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const selectable = boxes.filter((b) => b.status !== "returned");
  const toggle = (id: string, on: boolean) => setSel((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });

  async function returnSelected() {
    setLoading(true); setError(null);
    const { error } = await getSupabase().rpc("return_to_provider", { p_instruments: [...sel], p_notes: notes.trim() || null });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`${sel.size} caja(s) devueltas al proveedor`);
    setSel(new Set()); setOpen(false); setNotes("");
    router.refresh();
  }

  if (boxes.length === 0) return <EmptyState title="Este proveedor aún no tiene cajas registradas" />;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {canReturn && <>
          <Button variant="secondary" size="sm" onClick={() => setSel(new Set(selectable.map((b) => b.id)))}>Seleccionar todas las que están en el centro</Button>
          <Button variant="danger" size="sm" disabled={sel.size === 0} onClick={() => setOpen(true)}>Devolver al proveedor ({sel.size})</Button>
        </>}
        {sel.size > 0 && <ButtonLink size="sm" variant="secondary" href={`/etiquetas/hoja?${[...sel].map((i) => `id=${encodeURIComponent(i)}`).join("&")}`}>Etiquetas ({sel.size})</ButtonLink>}
      </div>
      <Card className="divide-y divide-slate-100">
        {boxes.map((b) => (
          <div key={b.id} className="flex items-center gap-3 px-4 py-3">
            {canReturn && <input type="checkbox" aria-label={`Seleccionar ${b.id}`} disabled={b.status === "returned"} checked={sel.has(b.id)} onChange={(e) => toggle(b.id, e.target.checked)} className="h-5 w-5 rounded" />}
            <Link href={`/inventario/${encodeURIComponent(b.id)}`} className="min-w-0 flex-1">
              <p className="truncate font-semibold text-slate-900"><span className="font-mono text-sm text-brand-800">{b.id}</span> {b.name}</p>
              <p className="text-xs text-slate-500">{b.location_name ?? "—"}{b.in_machine_name ? ` · en ${b.in_machine_name}` : ""}</p>
            </Link>
            <div className="flex shrink-0 items-center gap-1.5">{b.is_urgent && <UrgentBadge />}{b.held_incident_id && <HeldBadge />}{!b.is_operational && <Badge tone="red">No operativa</Badge>}<StatusBadge status={b.effective_status} /></div>
          </div>
        ))}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Devolver cajas al proveedor">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Se registrarán {sel.size} caja(s) como devueltas. Ya no podrán moverse en el sistema.</p>
          <Field label="Observación (opcional)"><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={inputClass} placeholder="Ej.: retira transportista, guía 1234" /></Field>
          {error && <Alert>{error}</Alert>}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button><Button variant="danger" loading={loading} onClick={returnSelected}>Confirmar devolución</Button></div>
        </div>
      </Modal>
    </>
  );
}
