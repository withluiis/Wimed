"use client";
import Link from "next/link";
import { useState } from "react";
import { NewProviderDialog } from "@/components/new-provider-dialog";
import { useToast } from "@/components/toast";
import { Alert, Button, ButtonLink, Card, Field, inputClass } from "@/components/ui";
import { PlusIcon, PrinterIcon } from "@/components/icons";
import { friendlyError } from "@/lib/errors";
import { getSupabase } from "@/lib/supabase/client";
import type { Provider } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Row { name: string; specialty: string; pieces: number }
const emptyRow = (): Row => ({ name: "", specialty: "", pieces: 0 });

export function IntakeForm({ initialProviders }: { initialProviders: Provider[] }) {
  const toast = useToast();
  const [providers, setProviders] = useState(initialProviders);
  const [providerId, setProviderId] = useState(initialProviders[0]?.id ?? "");
  const [newProv, setNewProv] = useState(false);
  const [reference, setReference] = useState("");
  const [expected, setExpected] = useState("");
  const [notes, setNotes] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [genCount, setGenCount] = useState(5);
  const [genName, setGenName] = useState("Caja");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ batchId: string; items: Array<{ id: string; name: string }> } | null>(null);

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  function generate() {
    const n = Math.min(Math.max(1, genCount), 100);
    setRows(Array.from({ length: n }, (_, i) => ({ name: `${genName.trim() || "Caja"} ${i + 1}`, specialty: "", pieces: 0 })));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!providerId) return setError("Elige o crea el proveedor.");
    const items = rows.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), specialty: r.specialty.trim() || null, pieces_expected: r.pieces }));
    if (items.length === 0) return setError("Agrega al menos una caja con nombre.");
    setLoading(true);
    const { data, error } = await getSupabase().rpc("register_loan_batch", {
      p_provider: providerId, p_reference: reference.trim() || null, p_expected_return: expected || null,
      p_notes: notes.trim() || null, p_items: items, p_urgent: urgent,
    });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    const res = data as { batch_id: string; items: Array<{ id: string; name: string }> };
    setResult({ batchId: res.batch_id, items: res.items });
    toast.success(`${res.items.length} caja(s) ingresadas`);
  }

  if (result) {
    return (
      <Card className="max-w-2xl space-y-4 p-5">
        <h2 className="text-lg font-bold text-emerald-700">✓ {result.items.length} caja(s) ingresadas</h2>
        <p className="text-sm text-slate-600">Imprime las etiquetas y pégalas en las cajas. Están en Recepción de material (área sucia){urgent ? " y marcadas como URGENTES" : ""}.</p>
        <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
          {result.items.map((i) => (
            <li key={i.id} className="px-3 py-2 text-sm"><Link href={`/inventario/${i.id}`} className="font-mono font-bold text-brand-800 hover:underline">{i.id}</Link> · {i.name}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/etiquetas/hoja?batch=${result.batchId}`}><PrinterIcon /> Imprimir etiquetas QR</ButtonLink>
          <ButtonLink variant="secondary" href={`/proveedores/${providerId}?batch=${result.batchId}`}>Ver ingreso</ButtonLink>
          <Button variant="ghost" onClick={() => { setResult(null); setRows([emptyRow()]); setReference(""); setNotes(""); setUrgent(false); }}>Registrar otro ingreso</Button>
        </div>
      </Card>
    );
  }

  return (
    <>
      <form onSubmit={submit} className="max-w-3xl space-y-5">
        <Card className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field label="Proveedor">
              <select required value={providerId} onChange={(e) => setProviderId(e.target.value)} className={inputClass}>
                {providers.length === 0 && <option value="">— Crea un proveedor —</option>}
                {providers.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
              </select>
            </Field>
            <Button variant="secondary" onClick={() => setNewProv(true)}><PlusIcon /> Nuevo proveedor</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="N° de guía u orden (opcional)"><input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} className={inputClass} /></Field>
            <Field label="Devolución prevista (opcional)"><input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} className={inputClass} /></Field>
          </div>
          <Field label="Notas (opcional)" hint="No escribas datos de pacientes."><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={inputClass} /></Field>
          <label className={cn("flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-2", urgent ? "bg-red-50 ring-red-500" : "ring-slate-200")}>
            <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="h-6 w-6 rounded text-red-600" />
            <span><span className="block text-sm font-bold text-red-700">Cirugía en tránsito: reproceso URGENTE</span><span className="block text-xs text-slate-600">Todas las cajas de este ingreso se destacan en el panel.</span></span>
          </label>
        </Card>

        <Card className="space-y-3 p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Cajas del ingreso ({rows.filter((r) => r.name.trim()).length})</h2>
          <div className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
            <Field label="Cantidad" className="w-24"><input type="number" min={1} max={100} value={genCount} onChange={(e) => setGenCount(Number(e.target.value))} className={inputClass} /></Field>
            <Field label="Nombre base" className="min-w-40 flex-1"><input value={genName} onChange={(e) => setGenName(e.target.value)} maxLength={100} className={inputClass} /></Field>
            <Button variant="secondary" onClick={generate}>Generar filas</Button>
          </div>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[2fr_1.2fr_6rem_auto]">
                <input aria-label={`Nombre caja ${i + 1}`} placeholder="Nombre de la caja" value={r.name} onChange={(e) => update(i, { name: e.target.value })} maxLength={160} className={inputClass} />
                <input aria-label="Especialidad" placeholder="Especialidad" value={r.specialty} onChange={(e) => update(i, { specialty: e.target.value })} maxLength={80} className={`${inputClass} hidden sm:block`} />
                <input aria-label="Piezas" type="number" min={0} placeholder="Piezas" value={r.pieces || ""} onChange={(e) => update(i, { pieces: Math.max(0, Number(e.target.value)) })} className={`${inputClass} hidden sm:block`} />
                <button type="button" aria-label="Quitar fila" className="rounded-lg px-3 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => setRows((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : x))}>✕</button>
              </div>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={() => setRows((r) => [...r, emptyRow()])}><PlusIcon width={16} height={16} /> Agregar fila</Button>
        </Card>

        {error && <Alert>{error}</Alert>}
        <Button type="submit" size="lg" loading={loading} disabled={!providerId}>Registrar ingreso y generar QR</Button>
      </form>
      <NewProviderDialog open={newProv} onClose={() => setNewProv(false)} onCreated={(p) => { setProviders((l) => [...l, p].sort((a, b) => a.name.localeCompare(b.name))); setProviderId(p.id); }} />
    </>
  );
}
