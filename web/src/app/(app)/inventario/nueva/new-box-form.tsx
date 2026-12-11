"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { useToast } from "@/components/toast";
import { Alert, Button, Card, Field, inputClass } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { getSupabase } from "@/lib/supabase/client";

export function NewBoxForm({ specialties }: { specialties: string[] }) {
  const { locations } = useApp();
  const router = useRouter();
  const toast = useToast();
  const supabase = getSupabase();
  const startLocs = locations.filter((l) => ["dirty", "washing", "assembly"].includes(l.kind));

  const [prefix, setPrefix] = useState("WIM-C");
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [pieces, setPieces] = useState(0);
  const [locCode, setLocCode] = useState(startLocs[0]?.code ?? "RECEPCION");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function suggest() {
    setError(null);
    const { data, error } = await supabase.rpc("next_instrument_id", { p_prefix: prefix });
    if (error) return setError(friendlyError(error));
    setId(data as string);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const code = id.trim().toUpperCase();
    const { error } = await supabase.rpc("register_instrument", {
      p_id: code, p_name: name.trim(), p_specialty: specialty.trim() || null,
      p_pieces_expected: pieces, p_location_code: locCode, p_notes: notes.trim() || null,
    });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`Caja ${code} creada`);
    router.push(`/inventario/${encodeURIComponent(code)}`);
    router.refresh();
  }

  return (
    <Card className="max-w-2xl p-5">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[8rem_1fr_auto] sm:items-end">
          <Field label="Prefijo"><input value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} maxLength={12} className={`${inputClass} font-mono`} /></Field>
          <Field label="Código (contenido del QR)" hint="Letras, números, guion o punto. Ej.: WIM-C520">
            <input required value={id} onChange={(e) => setId(e.target.value.toUpperCase())} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9_.\-]{1,39}" className={`${inputClass} font-mono`} />
          </Field>
          <Button variant="secondary" onClick={suggest}>Sugerir siguiente</Button>
        </div>
        <Field label="Nombre de la caja"><input required minLength={2} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Ej.: CAJA DE SUTURA MENOR N°4" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Especialidad">
            <input list="specs" value={specialty} onChange={(e) => setSpecialty(e.target.value)} maxLength={80} className={inputClass} />
            <datalist id="specs">{specialties.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <Field label="Piezas esperadas"><input type="number" min={0} value={pieces} onChange={(e) => setPieces(Math.max(0, Number(e.target.value)))} className={inputClass} /></Field>
        </div>
        <Field label="Ubicación inicial" hint="Una caja nueva no se considera estéril hasta pasar por «En proceso».">
          <select value={locCode} onChange={(e) => setLocCode(e.target.value)} className={inputClass}>
            {startLocs.map((l) => <option key={l.id} value={l.code}>{l.name}</option>)}
          </select>
        </Field>
        <Field label="Notas (opcional)"><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={inputClass} /></Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" size="lg" loading={loading}>Crear caja y ver QR</Button>
      </form>
    </Card>
  );
}
