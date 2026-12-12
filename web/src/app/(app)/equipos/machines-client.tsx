"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app-context";
import { DestinationPicker } from "@/components/destination-picker";
import { Elapsed } from "@/components/elapsed";
import { PlusIcon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { QrScanner } from "@/components/qr-scanner";
import { ScanInput } from "@/components/scan-input";
import { useToast } from "@/components/toast";
import { Alert, Badge, Button, Card, EmptyState, Field, UrgentBadge, inputClass } from "@/components/ui";
import { CODE_PATTERN, parseScannedCode } from "@/lib/code";
import { friendlyError } from "@/lib/errors";
import { isStaff } from "@/lib/flow";
import { LOADABLE, MACHINE_STATUS_META, MACHINE_TYPES, MACHINE_TYPE_LABELS, TONE_ACCENT } from "@/lib/labels";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { AppLocation, InstrumentOverview, LocationKind, MachineOverview, MachineType } from "@/lib/types";

export interface CycleItem { id: string; name: string; is_urgent: boolean; location_name: string | null; in_cycle_id: string }

const isWasher = (t: MachineType) => t === "washer" || t === "ultrasound";
const expectedKinds = (t: MachineType): LocationKind[] => (isWasher(t) ? ["dirty", "washing"] : ["assembly", "processing"]);

type Dlg =
  | { kind: "load"; machine: MachineOverview }
  | { kind: "finish"; machine: MachineOverview; items: CycleItem[] }
  | { kind: "remove"; machine: MachineOverview; item: CycleItem }
  | { kind: "add" }
  | null;

export function MachinesBoard({ machines, items }: { machines: MachineOverview[]; items: CycleItem[] }) {
  const { profile } = useApp();
  const router = useRouter();
  const toast = useToast();
  const staff = isStaff(profile.role);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // En el celular las máquinas son fichas compactas; al tocar una se abre su detalle (cajas dentro).
  const [pickedId, setPickedId] = useState<string | null>(null);

  const byType = useMemo(
    () => MACHINE_TYPES.map((t) => ({ type: t, list: machines.filter((m) => m.type === t) })).filter((g) => g.list.length),
    [machines],
  );
  const itemsByCycle = useMemo(() => {
    const map = new Map<string, CycleItem[]>();
    for (const i of items) map.set(i.in_cycle_id, [...(map.get(i.in_cycle_id) ?? []), i]);
    return map;
  }, [items]);

  async function setStatus(m: MachineOverview, status: "available" | "maintenance") {
    setBusyId(m.id);
    const { error } = await getSupabase().rpc("set_machine_status", { p_machine: m.id, p_status: status });
    setBusyId(null);
    if (error) return toast.error(friendlyError(error));
    toast.success(`${m.name}: ${MACHINE_STATUS_META[status].label.toLowerCase()}`);
    router.refresh();
  }

  const defaultId = machines.find((m) => m.status === "in_use")?.id ?? null;
  const activeId = pickedId === null ? defaultId : pickedId || null;
  const activeMachine = machines.find((m) => m.id === activeId) ?? null;

  function renderCard(m: MachineOverview) {
    const inside = m.cycle_id ? itemsByCycle.get(m.cycle_id) ?? [] : [];
    const st = MACHINE_STATUS_META[m.status];
    const loadable = LOADABLE.includes(m.type);
    return (
      <Card key={m.id} className={cn("relative flex min-w-0 flex-col overflow-hidden p-4 pl-5", m.status === "in_use" && "ring-sky-500/50")}>
        <span className={cn("absolute inset-y-0 left-0 w-1", TONE_ACCENT[st.tone].bar)} aria-hidden />
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">{m.name}</h2>
            <p className="text-xs text-slate-500">{MACHINE_TYPE_LABELS[m.type].one}</p>
          </div>
          <Badge tone={st.tone}>{st.label}</Badge>
        </div>

        {m.status === "in_use" && (
          <div className="mt-3 flex-1 space-y-2">
            <p className="text-xs text-slate-600">
              Ciclo iniciado hace <strong><Elapsed since={m.cycle_started_at} /></strong>
              {m.cycle_started_by && <> por {m.cycle_started_by}</>}{m.cycle_program && <> · {m.cycle_program}</>}
            </p>
            <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
              {inside.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0 truncate"><span className="font-mono text-xs font-bold text-brand-800">{i.id}</span> {i.name}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {i.is_urgent && <UrgentBadge />}
                    {staff && <button type="button" className="text-xs font-semibold text-red-700 hover:underline" onClick={() => setDlg({ kind: "remove", machine: m, item: i })}>Retirar</button>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {staff && (
          <div className="mt-4 flex flex-wrap gap-2">
            {m.status === "available" && loadable && <Button size="sm" onClick={() => setDlg({ kind: "load", machine: m })}>Cargar cajas</Button>}
            {m.status === "available" && <Button size="sm" variant="secondary" loading={busyId === m.id} onClick={() => setStatus(m, "maintenance")}>Mantención</Button>}
            {m.status === "in_use" && <Button size="sm" variant="success" onClick={() => setDlg({ kind: "finish", machine: m, items: inside })}>Finalizar ciclo</Button>}
            {(m.status === "maintenance" || m.status === "out_of_service") && <Button size="sm" loading={busyId === m.id} onClick={() => setStatus(m, "available")}>Dejar disponible</Button>}
          </div>
        )}
      </Card>
    );
  }

  return (
    <>
      {byType.length > 0 && (
        <div className="mb-4 grid grid-cols-3 gap-2 md:gap-3">
          {byType.map(({ type, list }) => {
            const free = list.filter((m) => m.status === "available").length;
            return (
              <Card key={type} className="p-3 md:p-4">
                <p className="text-[10px] font-semibold uppercase leading-tight tracking-wide text-slate-500 md:text-xs">{MACHINE_TYPE_LABELS[type].many}</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900 md:text-3xl">{free}<span className="text-base font-semibold text-slate-400 md:text-lg"> / {list.length}</span></p>
                <p className="text-[11px] text-slate-600 md:text-xs">{free === 1 ? "disponible" : "disponibles"}</p>
              </Card>
            );
          })}
        </div>
      )}

      {staff && (
        <div className="mb-4"><Button variant="secondary" onClick={() => setDlg({ kind: "add" })}><PlusIcon /> Agregar equipo</Button></div>
      )}

      {machines.length === 0 ? (
        <EmptyState title="Aún no hay equipos registrados">
          {staff ? "Agrega los autoclaves, lavadoras y esterilizadores reales del centro." : "Un administrador o el personal de esterilización debe registrarlos."}
        </EmptyState>
      ) : (
        <>
          {/* Computador y tablet: todas las tarjetas con su detalle */}
          <div className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-3">{machines.map((m) => renderCard(m))}</div>

          {/* Teléfono: fichas compactas de 2 columnas y detalle de la elegida */}
          <div className="md:hidden">
            <ul className="grid grid-cols-2 gap-2">
              {machines.map((m) => {
                const st = MACHINE_STATUS_META[m.status];
                const accent = TONE_ACCENT[st.tone];
                const open = activeId === m.id;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => setPickedId(open ? "" : m.id)}
                      aria-expanded={open}
                      className={cn("relative block w-full overflow-hidden rounded-xl bg-card p-3 pl-4 text-left ring-1 active:scale-[.98]", open ? "ring-brand-500" : "ring-slate-200/80")}
                    >
                      <span className={cn("absolute inset-y-0 left-0 w-1", accent.bar)} aria-hidden />
                      <p className="truncate text-sm font-bold text-slate-900">{m.name}</p>
                      <p className="truncate text-[11px] text-slate-500">{MACHINE_TYPE_LABELS[m.type].one}</p>
                      <p className={cn("mt-1.5 text-xs font-semibold", accent.text)}>{st.label}</p>
                      <p className="text-[11px] text-slate-500">
                        {m.status === "in_use" ? <>{m.items_count} caja{Number(m.items_count) === 1 ? "" : "s"} · <Elapsed since={m.cycle_started_at} /></> : "Sin carga"}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
            {activeMachine && <div className="mt-3">{renderCard(activeMachine)}</div>}
          </div>
        </>
      )}

      {dlg?.kind === "load" && <LoadDialog machine={dlg.machine} onClose={() => setDlg(null)} />}
      {dlg?.kind === "finish" && <FinishDialog machine={dlg.machine} items={dlg.items} onClose={() => setDlg(null)} />}
      {dlg?.kind === "remove" && <RemoveDialog machine={dlg.machine} item={dlg.item} onClose={() => setDlg(null)} />}
      {dlg?.kind === "add" && <AddMachineDialog onClose={() => setDlg(null)} />}
    </>
  );
}

/* ------------------------------------------------------------------ cargar */
function LoadDialog({ machine, onClose }: { machine: MachineOverview; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const supabase = getSupabase();
  const kinds = expectedKinds(machine.type);
  const stageName = isWasher(machine.type) ? "área sucia / lavado" : "armado / en proceso";

  const [candidates, setCandidates] = useState<InstrumentOverview[] | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [extras, setExtras] = useState<InstrumentOverview[]>([]);
  const [program, setProgram] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("instrument_overview").select("*").in("location_kind", kinds).is("in_cycle_id", null)
        .order("is_urgent", { ascending: false }).order("name").limit(200);
      if (!cancelled) setCandidates((data ?? []) as InstrumentOverview[]);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const offStage = extras.filter((e) => !e.location_kind || !kinds.includes(e.location_kind));
  const ids = [...checked, ...extras.map((e) => e.id)];

  async function submit() {
    if (ids.length === 0) return setError("Selecciona o escanea al menos una caja.");
    if (offStage.length > 0 && !confirmed) return setError("Confirma que quieres cargar cajas fuera de la etapa esperada.");
    setLoading(true); setError(null);
    const { error } = await supabase.rpc("load_machine", {
      p_machine: machine.id, p_instruments: ids, p_program: program.trim() || null, p_confirm_skip: offStage.length > 0 && confirmed,
    });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`${ids.length} caja(s) cargadas en ${machine.name}`);
    onClose();
    router.refresh();
  }

  return (
    <Modal open onClose={onClose} title={`Cargar ${machine.name}`} wide>
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-800">Escanea las cajas que entran al equipo</p>
            <QrScanner onCode={addByCode} />
            <ScanInput onSubmit={addByCode} />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-semibold text-slate-800">O selecciona ({stageName})</p>
            <div className="max-h-64 overflow-y-auto rounded-lg ring-1 ring-slate-200">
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
                  <button type="button" className="text-xs font-semibold text-red-700" onClick={() => setExtras((x) => x.filter((y) => y.id !== e.id))}>Quitar</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <Field label="Programa / ciclo (opcional)"><input value={program} onChange={(e) => setProgram(e.target.value)} maxLength={80} className={inputClass} placeholder="Ej.: 134 °C · 18 min" /></Field>
        {offStage.length > 0 && (
          <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <input type="checkbox" className="mt-0.5 h-5 w-5 rounded" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            Hay {offStage.length} caja(s) que no están en {stageName}. Confirmo cargarlas igualmente (quedará marcado como salto de etapa).
          </label>
        )}
        {error && <Alert>{error}</Alert>}
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-700">{ids.length} caja(s) seleccionadas</span>
          <div className="flex gap-2"><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button onClick={submit} loading={loading}>Iniciar ciclo</Button></div>
        </div>
      </div>
    </Modal>
  );
}

/* --------------------------------------------------------------- finalizar */
function FinishDialog({ machine, items, onClose }: { machine: MachineOverview; items: CycleItem[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [success, setSuccess] = useState<boolean | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const washer = isWasher(machine.type);

  const effect = success === null ? null : washer
    ? success ? "Las cajas pasan a Área de armado." : "Las cajas se quedan en lavado para repetir el proceso."
    : success ? "Las cajas quedan ESTÉRILES en la central, con su fecha de vencimiento." : "Las cajas vuelven a Área de armado y quedan marcadas como reproceso URGENTE.";

  async function submit() {
    if (success === null) return setError("Indica si el ciclo fue correcto o falló.");
    setLoading(true); setError(null);
    const { error } = await getSupabase().rpc("finish_cycle", { p_cycle: machine.cycle_id, p_success: success, p_notes: notes.trim() || null });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`${machine.name} disponible. ${items.length} caja(s) actualizadas.`);
    onClose();
    router.refresh();
  }

  return (
    <Modal open onClose={onClose} title={`Finalizar ciclo · ${machine.name}`}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">{items.length} caja(s) dentro del equipo.</p>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setSuccess(true)} className={cn("rounded-xl border-2 px-3 py-4 text-sm font-bold", success === true ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-700")}>✓ Ciclo correcto</button>
          <button type="button" onClick={() => setSuccess(false)} className={cn("rounded-xl border-2 px-3 py-4 text-sm font-bold", success === false ? "border-red-600 bg-red-50 text-red-800" : "border-slate-200 text-slate-700")}>✕ Ciclo fallido</button>
        </div>
        {effect && <Alert tone={success ? "green" : "amber"}>{effect}</Alert>}
        <Field label="Observaciones (opcional)"><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={inputClass} /></Field>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button onClick={submit} loading={loading}>Finalizar</Button></div>
      </div>
    </Modal>
  );
}

/* ----------------------------------------------------------------- retirar */
function RemoveDialog({ machine, item, onClose }: { machine: MachineOverview; item: CycleItem; onClose: () => void }) {
  const { profile, locations } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [dest, setDest] = useState<AppLocation | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!dest) return setError("Elige a dónde va la caja.");
    setLoading(true); setError(null);
    const { error } = await getSupabase().rpc("remove_from_cycle", { p_cycle: machine.cycle_id, p_instrument: item.id, p_to_location: dest.id, p_reason: reason.trim() || null });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`${item.id} retirada de ${machine.name}`);
    onClose();
    router.refresh();
  }

  return (
    <Modal open onClose={onClose} title={`Retirar ${item.id} de ${machine.name}`}>
      <div className="space-y-4">
        <DestinationPicker locations={locations} role={profile.role} selectedId={dest?.id} onPick={setDest} exclude={["sterile_central", "sterile_or", "external_out"]} />
        <Field label="Motivo (opcional)"><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={inputClass} placeholder="Ej.: cargada por error" /></Field>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button variant="danger" onClick={submit} loading={loading}>Retirar del equipo</Button></div>
      </div>
    </Modal>
  );
}

/* ----------------------------------------------------------------- agregar */
function AddMachineDialog({ onClose }: { onClose: () => void }) {
  const { profile } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [type, setType] = useState<MachineType>("autoclave");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    const { error } = await getSupabase().from("machines").insert({ center_id: profile.center_id, name: name.trim(), type, notes: notes.trim() || null });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`Equipo «${name.trim()}» agregado`);
    onClose();
    router.refresh();
  }

  return (
    <Modal open onClose={onClose} title="Agregar equipo">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nombre"><input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Ej.: Autoclave 3" /></Field>
        <Field label="Tipo">
          <select value={type} onChange={(e) => setType(e.target.value as MachineType)} className={inputClass}>
            {MACHINE_TYPES.map((t) => <option key={t} value={t}>{MACHINE_TYPE_LABELS[t].one}</option>)}
          </select>
        </Field>
        <Field label="Notas (opcional)"><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={inputClass} /></Field>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" loading={loading}>Agregar</Button></div>
      </form>
    </Modal>
  );
}
