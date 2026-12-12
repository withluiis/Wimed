"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Elapsed } from "@/components/elapsed";
import { CheckCircleIcon, ClockIcon, MachineIcon, MapPinIcon, SearchIcon } from "@/components/icons";
import { HeldBoxNotice } from "@/components/held-box-notice";
import { QrScanner } from "@/components/qr-scanner";
import { Badge, Card, EmptyState, HeldBadge, KindBadge, StatusBadge, UrgentBadge, inputClass } from "@/components/ui";
import { ACTION_LABELS, MACHINE_TYPE_LABELS } from "@/lib/labels";
import { parseScannedCode } from "@/lib/code";
import { friendlyError } from "@/lib/errors";
import { getSupabase } from "@/lib/supabase/client";
import type { InstrumentOverview, MachineOverview, MovementRow } from "@/lib/types";
import { formatDateTime, sanitizeSearch } from "@/lib/utils";

interface Detail { box: InstrumentOverview; moves: MovementRow[]; machine: MachineOverview | null }

/** Consulta de trazabilidad de una caja. No escribe en la base de datos. */
export function TrazarClient() {
  const [text, setText] = useState("");
  const [results, setResults] = useState<InstrumentOverview[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const reqId = useRef(0);

  const term = useMemo(() => sanitizeSearch(text), [text]);
  const searchable = term.length >= 2;

  const openBox = useCallback(async (id: string) => {
    const mine = ++reqId.current;
    setLoading(true);
    setError(null);
    const supabase = getSupabase();
    const [boxRes, movesRes] = await Promise.all([
      supabase.from("instrument_overview").select("*").eq("id", id).maybeSingle(),
      supabase.from("movement_history").select("*").eq("instrument_id", id).order("created_at", { ascending: false }).limit(8),
    ]);
    if (mine !== reqId.current) return;
    if (boxRes.error || movesRes.error) {
      setError(friendlyError(boxRes.error ?? movesRes.error));
      setLoading(false);
      return;
    }
    const box = boxRes.data as InstrumentOverview | null;
    if (!box) {
      setDetail(null);
      setError(`No existe ninguna caja con el código ${id}.`);
      setLoading(false);
      return;
    }
    let machine: MachineOverview | null = null;
    if (box.in_cycle_id) {
      const m = await supabase.from("machine_overview").select("*").eq("cycle_id", box.in_cycle_id).maybeSingle();
      if (mine !== reqId.current) return;
      machine = (m.data as MachineOverview | null) ?? null;
    }
    setDetail({ box, moves: (movesRes.data ?? []) as MovementRow[], machine });
    setLoading(false);
  }, []);

  // Búsqueda por nombre, código o número de caja (con pequeña espera mientras se escribe).
  useEffect(() => {
    if (!searchable) return;
    const mine = ++reqId.current;
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      const { data, error } = await getSupabase()
        .from("instrument_overview")
        .select("*")
        .or(`id.ilike.%${term}%,name.ilike.%${term}%`)
        .order("id")
        .limit(15);
      if (mine !== reqId.current) return;
      if (error) setError(friendlyError(error));
      else setResults((data ?? []) as InstrumentOverview[]);
      setLoading(false);
    }, 280);
    return () => clearTimeout(t);
  }, [term, searchable]);

  function onScan(raw: string) {
    const code = parseScannedCode(raw);
    setScanning(false);
    setText(code);
    void openBox(code);
  }

  const shown = searchable ? results : [];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div className="relative">
          <SearchIcon width={18} height={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={text}
            onChange={(e) => { setText(e.target.value); setDetail(null); setError(null); }}
            onKeyDown={(e) => { if (e.key === "Enter" && text.trim()) { e.preventDefault(); void openBox(parseScannedCode(text)); } }}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            aria-label="Buscar caja por nombre, código o número"
            placeholder="Nombre, código o número de caja"
            className={`${inputClass} pl-10`}
          />
        </div>
        <div>
          <button
            type="button"
            onClick={() => setScanning((v) => !v)}
            className="btn-aqua lift w-full rounded-xl px-4 py-2.5 text-sm font-bold text-white"
            aria-expanded={scanning}
          >
            {scanning ? "Cerrar cámara" : "Escanear código QR"}
          </button>
          {scanning && <div className="mt-3"><QrScanner onCode={onScan} label="Apunta al QR de la caja" /></div>}
        </div>

        {searchable && (
          <ul className={`space-y-1.5 ${detail ? "hidden lg:block" : ""}`} aria-label="Resultados">
            {shown.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => void openBox(b.id)}
                  className={`lift flex w-full items-center justify-between gap-2 rounded-xl bg-card px-3 py-2.5 text-left ring-1 ${detail?.box.id === b.id ? "ring-brand-500" : "ring-slate-200/80"}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900"><span className="font-mono text-xs text-brand-700">{b.id}</span> {b.name}</span>
                    <span className="block truncate text-xs text-slate-500">{b.location_name ?? "Sin ubicación"}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">{b.is_urgent && <UrgentBadge />}{b.held_incident_id && <HeldBadge />}</span>
                </button>
              </li>
            ))}
            {!loading && shown.length === 0 && !error && <li className="px-1 text-sm text-slate-500">Sin coincidencias para «{term}».</li>}
          </ul>
        )}
      </div>

      <div className="min-w-0" aria-live="polite">
        {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-700 ring-1 ring-red-500/30">{error}</p>}
        {!error && !detail && (
          <EmptyState title={loading ? "Buscando…" : "Elige una caja"}>
            Escribe parte del nombre o del código, o escanea su QR, para ver su recorrido completo.
          </EmptyState>
        )}
        {detail && <BoxTrace d={detail} />}
      </div>
    </div>
  );
}

function BoxTrace({ d }: { d: Detail }) {
  const { box, moves, machine } = d;
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div>
        <p className="font-mono text-sm font-bold text-brand-700">{box.id}</p>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">{box.name}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <StatusBadge status={box.effective_status} />
          {box.is_urgent && <UrgentBadge />}
          {box.held_incident_id && <HeldBadge />}
          {box.ownership === "external" && <Badge tone="indigo">Externa{box.provider_name ? ` · ${box.provider_name}` : ""}</Badge>}
          {!box.is_operational && <Badge tone="red">No operativa</Badge>}
        </div>
      </div>

      <HeldBoxNotice box={box} actions={false} />

      <dl className="grid gap-2 sm:grid-cols-2">
        <Fact icon={<MapPinIcon width={16} height={16} />} label="Ubicación actual">
          <span className="flex flex-wrap items-center gap-2">{box.location_name ?? "—"}{box.location_kind && <KindBadge kind={box.location_kind} />}</span>
        </Fact>
        <Fact icon={<MachineIcon width={16} height={16} />} label="Equipo asociado">
          {box.in_machine_name ? (
            <>
              {box.in_machine_name}{machine && <span className="text-slate-500"> · {MACHINE_TYPE_LABELS[machine.type].one}</span>}
              {machine?.cycle_started_at && (
                <span className="block text-xs text-slate-500">
                  Ciclo iniciado hace <strong className="text-slate-700"><Elapsed since={machine.cycle_started_at} /></strong>
                  {machine.cycle_program && <> · {machine.cycle_program}</>}
                  {machine.cycle_started_by && <> · {machine.cycle_started_by}</>}
                </span>
              )}
            </>
          ) : "Ninguno"}
        </Fact>
        <Fact icon={<ClockIcon width={16} height={16} />} label="Prioridad de reproceso">
          {box.is_urgent ? (
            <span className="text-red-700">
              Urgente desde hace <strong><Elapsed since={box.urgent_set_at} /></strong>
              {box.urgent_reason && <span className="block text-xs text-slate-600">«{box.urgent_reason}»</span>}
            </span>
          ) : "Normal"}
        </Fact>
        <Fact icon={<CheckCircleIcon width={16} height={16} />} label="Esterilización">
          {box.sterilized_at ? <>{formatDateTime(box.sterilized_at)}{box.expires_at && <span className="block text-xs text-slate-500">Vence {formatDateTime(box.expires_at)}</span>}</> : "Sin esterilizar"}
        </Fact>
      </dl>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Últimos movimientos</h3>
          <Link href={`/inventario/${encodeURIComponent(box.id)}`} className="text-xs font-semibold text-brand-700 hover:underline">Historial completo →</Link>
        </div>
        {moves.length === 0 ? (
          <p className="text-sm text-slate-500">Sin movimientos registrados.</p>
        ) : (
          <ol className="relative space-y-3 border-l border-slate-200 pl-4">
            {moves.map((m) => (
              <li key={m.id} className="relative">
                <span className="absolute -left-[1.3rem] top-1.5 h-2 w-2 rounded-full bg-brand-500 ring-4 ring-card" aria-hidden />
                <p className="text-sm font-semibold text-slate-800">
                  {ACTION_LABELS[m.action]}
                  {m.to_location_name && m.from_location_id !== m.to_location_id && <span className="font-normal text-slate-600"> → {m.to_location_name}</span>}
                  {m.machine_name && <span className="font-normal text-slate-600"> · {m.machine_name}</span>}
                </p>
                <p className="text-xs text-slate-500">{m.operator_name} · {formatDateTime(m.created_at)}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Card>
  );
}

function Fact({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-slate-200/70">
      <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{icon} {label}</dt>
      <dd className="mt-1 text-sm font-medium text-slate-900">{children}</dd>
    </div>
  );
}
