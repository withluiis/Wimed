"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useApp } from "@/components/app-context";
import { DestinationPicker } from "@/components/destination-picker";
import { PlusIcon } from "@/components/icons";
import { EvaluateIncidentDialog, ReportIncidentDialog } from "@/components/incident-dialogs";
import { Modal } from "@/components/modal";
import { CycleTimer } from "@/components/cycle-timer";
import { MachineDot, MachineLines } from "@/components/machine-tile";
import { StartCycleDialog } from "@/components/start-cycle-dialog";
import { useToast } from "@/components/toast";
import { Alert, Badge, Button, Card, EmptyState, Field, UrgentBadge, inputClass } from "@/components/ui";
import { cycleInfo, formatCountdown, machineDisplay } from "@/lib/cycle";
import { useNow } from "@/lib/use-now";
import { friendlyError } from "@/lib/errors";
import { isStaff } from "@/lib/flow";
import { INCIDENT_KIND_LABELS, LOADABLE, MACHINE_STATUS_META, MACHINE_TYPES, MACHINE_TYPE_LABELS, TONE_ACCENT } from "@/lib/labels";
import { getSupabase } from "@/lib/supabase/client";
import { cn, formatDateTime } from "@/lib/utils";
import type { AppLocation, MachineOverview, MachineType } from "@/lib/types";

export interface CycleItem { id: string; name: string; is_urgent: boolean; location_name: string | null; in_cycle_id: string }

const isWasher = (t: MachineType) => t === "washer" || t === "ultrasound";

type Dlg =
  | { kind: "load"; machine: MachineOverview }
  | { kind: "finish"; machine: MachineOverview; items: CycleItem[] }
  | { kind: "remove"; machine: MachineOverview; item: CycleItem }
  | { kind: "report"; machine: MachineOverview }
  | { kind: "evaluate"; machine: MachineOverview }
  | { kind: "add" }
  | null;

export function MachinesBoard({ machines, items }: { machines: MachineOverview[]; items: CycleItem[] }) {
  const { profile } = useApp();
  const router = useRouter();
  const toast = useToast();
  const staff = isStaff(profile.role);
  const now = useNow();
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

  const defaultId = machines.find((m) => m.blocked)?.id ?? machines.find((m) => m.status === "in_use")?.id ?? null;
  const activeId = pickedId === null ? defaultId : pickedId || null;
  const activeMachine = machines.find((m) => m.id === activeId) ?? null;

  function renderCard(m: MachineOverview) {
    const inside = m.cycle_id ? itemsByCycle.get(m.cycle_id) ?? [] : [];
    const d = machineDisplay(m, now);
    const info = cycleInfo(m, now);
    const loadable = LOADABLE.includes(m.type);
    const free = m.status === "available" && !m.blocked;
    const pending = Number(m.incident_held_pending);
    return (
      <Card key={m.id} className={cn("relative flex min-w-0 flex-col overflow-hidden p-4 pl-5", m.blocked ? "ring-red-500/60" : m.status === "in_use" && (d.awaiting ? "ring-amber-500/60" : "ring-sky-500/50"))}>
        <span className={cn("absolute inset-y-0 left-0 w-1", TONE_ACCENT[d.tone].bar)} aria-hidden />
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">{m.name}</h2>
            <p className="text-xs text-slate-500">{MACHINE_TYPE_LABELS[m.type].one}</p>
          </div>
          <Badge tone={d.tone}>{d.label}</Badge>
        </div>

        {m.blocked && (
          <div className="mt-3 flex-1"><div className="rounded-lg bg-red-500/10 px-3 py-2.5 text-sm text-red-800 ring-1 ring-red-500/40">
            <p className="font-bold">{m.incident_kind ? INCIDENT_KIND_LABELS[m.incident_kind] : "Incidente abierto"}</p>
            {m.incident_description && <p className="mt-0.5">«{m.incident_description}»</p>}
            <p className="mt-1 text-xs text-red-700">
              Abierto {formatDateTime(m.incident_opened_at)}{m.incident_opened_by ? ` por ${m.incident_opened_by}` : ""}
              {pending > 0 ? ` · ${pending} caja${pending === 1 ? "" : "s"} retenida${pending === 1 ? "" : "s"} por evaluar` : ""}
            </p>
            {!staff && <p className="mt-1 text-xs font-semibold">Esterilización debe evaluarlo antes de volver a usarlo.</p>}
          </div></div>
        )}

        {m.status === "in_use" && (
          <div className="mt-3 flex-1 space-y-3">
            <CycleTimer m={m} />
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
            {m.blocked && <Button size="sm" variant="danger" onClick={() => setDlg({ kind: "evaluate", machine: m })}>Evaluar y cerrar incidente</Button>}
            {free && loadable && <Button size="sm" onClick={() => setDlg({ kind: "load", machine: m })}>Registrar inicio de ciclo</Button>}
            {free && <Button size="sm" variant="secondary" loading={busyId === m.id} onClick={() => setStatus(m, "maintenance")}>Mantención</Button>}
            {m.status === "in_use" && (
              <Button size="sm" variant={d.awaiting || info.endMs === null ? "success" : "secondary"} onClick={() => setDlg({ kind: "finish", machine: m, items: inside })}>
                {d.awaiting ? "Confirmar resultado" : info.endMs === null ? "Finalizar ciclo" : "Confirmar antes de tiempo"}
              </Button>
            )}
            {!m.blocked && (m.status === "maintenance" || m.status === "out_of_service") && <Button size="sm" loading={busyId === m.id} onClick={() => setStatus(m, "available")}>Dejar disponible</Button>}
            {!m.blocked && <Button size="sm" variant="ghost" className="text-red-700" onClick={() => setDlg({ kind: "report", machine: m })}>Reportar incidente</Button>}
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
            const free = list.filter((m) => m.status === "available" && !m.blocked).length;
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
                const accent = TONE_ACCENT[machineDisplay(m, now).tone];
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
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-slate-900">{m.name}</span>
                        <MachineDot m={m} />
                      </span>
                      <span className="block truncate text-[11px] text-slate-500">{MACHINE_TYPE_LABELS[m.type].one}</span>
                      <MachineLines m={m} />
                    </button>
                  </li>
                );
              })}
            </ul>
            {activeMachine && <div className="mt-3">{renderCard(activeMachine)}</div>}
          </div>
        </>
      )}

      {dlg?.kind === "load" && <StartCycleDialog machine={dlg.machine} onClose={() => setDlg(null)} />}
      {dlg?.kind === "finish" && <FinishDialog machine={dlg.machine} items={dlg.items} onClose={() => setDlg(null)} />}
      {dlg?.kind === "remove" && <RemoveDialog machine={dlg.machine} item={dlg.item} onClose={() => setDlg(null)} />}
      {dlg?.kind === "report" && <ReportIncidentDialog machine={dlg.machine} onClose={() => setDlg(null)} />}
      {dlg?.kind === "evaluate" && <EvaluateIncidentDialog machine={dlg.machine} onClose={() => setDlg(null)} />}
      {dlg?.kind === "add" && <AddMachineDialog onClose={() => setDlg(null)} />}
    </>
  );
}

/* --------------------------------------------------------------- finalizar */
function FinishDialog({ machine, items, onClose }: { machine: MachineOverview; items: CycleItem[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const info = cycleInfo(machine, now);
  const [success, setSuccess] = useState<boolean | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const washer = isWasher(machine.type);

  const effect = success === null ? null : washer
    ? success ? "Las cajas pasan a Área de armado." : "Las cajas se quedan en lavado para repetir el proceso. El equipo quedará BLOQUEADO por un incidente hasta que esterilización lo evalúe."
    : success ? "Las cajas quedan ESTÉRILES en la central, con su fecha de vencimiento." : "Las cajas vuelven a Área de armado y quedan marcadas como reproceso URGENTE. El equipo quedará BLOQUEADO por un incidente hasta que esterilización lo evalúe.";

  async function submit() {
    if (success === null) return setError("Indica si el ciclo fue correcto o falló.");
    setLoading(true); setError(null);
    const { error } = await getSupabase().rpc("finish_cycle", { p_cycle: machine.cycle_id, p_success: success, p_notes: notes.trim() || null });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    if (success) toast.success(`${machine.name} disponible. ${items.length} caja(s) actualizadas.`);
    else toast.alert(`${machine.name} bloqueado por incidente. ${items.length} caja(s) vuelven a reprocesarse.`);
    onClose();
    router.refresh();
  }

  return (
    <Modal open onClose={onClose} title={`Confirmar resultado · ${machine.name}`}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {machine.cycle_number ? <>Ciclo N° <strong className="text-slate-800">{machine.cycle_number}</strong> · </> : null}{items.length} caja(s) dentro del equipo.
        </p>
        {info.phase === "running" && info.remainingMs !== null && (
          <Alert tone="amber">Aún faltan <strong className="tabular-nums">{formatCountdown(info.remainingMs)}</strong> del tiempo estimado. Confirma solo si el equipo ya terminó de verdad.</Alert>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setSuccess(true)} className={cn("rounded-xl border-2 px-3 py-4 text-sm font-bold", success === true ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-700")}>✓ Ciclo correcto</button>
          <button type="button" onClick={() => setSuccess(false)} className={cn("rounded-xl border-2 px-3 py-4 text-sm font-bold", success === false ? "border-red-600 bg-red-50 text-red-800" : "border-slate-200 text-slate-700")}>✕ Ciclo fallido</button>
        </div>
        {effect && <Alert tone={success ? "green" : "amber"}>{effect}</Alert>}
        <Field label={success === false ? "¿Qué falló? (queda en el incidente)" : "Observaciones (opcional)"}>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={inputClass} placeholder={success === false ? "Ej.: falla de vacío" : undefined} />
        </Field>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button variant={success === false ? "danger" : "primary"} onClick={submit} loading={loading}>{success === false ? "Registrar fallo y bloquear equipo" : "Confirmar resultado"}</Button></div>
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
