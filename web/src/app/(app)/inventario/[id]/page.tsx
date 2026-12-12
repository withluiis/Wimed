import Link from "next/link";
import { notFound } from "next/navigation";
import { BoxActions } from "./box-actions";
import { ExpiryText } from "@/components/box-summary";
import { PrinterIcon } from "@/components/icons";
import { QrSvg } from "@/components/qr";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { HeldBoxNotice } from "@/components/held-box-notice";
import { Badge, ButtonLink, Card, HeldBadge, StatusBadge, UrgentBadge } from "@/components/ui";
import { ACTION_LABELS } from "@/lib/labels";
import { requireActive } from "@/lib/session";
import type { InstrumentOverview, MovementRow } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: decodeURIComponent((await params).id).toUpperCase() };
}

export default async function BoxPage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id).toUpperCase();
  const { supabase } = await requireActive();

  const [boxRes, histRes] = await Promise.all([
    supabase.from("instrument_overview").select("*").eq("id", id).maybeSingle(),
    supabase.from("movement_history").select("*").eq("instrument_id", id).order("created_at", { ascending: false }).limit(100),
  ]);
  const box = boxRes.data as InstrumentOverview | null;
  if (!box) notFound();
  const history = (histRes.data ?? []) as MovementRow[];

  const info: Array<[string, React.ReactNode]> = [
    ["Ubicación actual", box.location_name ?? "—"],
    ["Especialidad", box.specialty ?? "—"],
    ["Piezas", `${box.pieces_actual} de ${box.pieces_expected}`],
    ["Esterilizada", formatDateTime(box.sterilized_at)],
    ["Vence", box.expires_at ? <>{formatDateTime(box.expires_at)} <ExpiryText box={box} /></> : "—"],
    ["Origen", box.ownership === "external" ? <Link className="font-semibold text-brand-700 hover:underline" href={`/proveedores/${box.provider_id}`}>Externa · {box.provider_name}</Link> : "Propia del centro"],
    ["Última actualización", `${formatDateTime(box.updated_at)}${box.last_updated_by_name ? ` · ${box.last_updated_by_name}` : ""}`],
  ];
  if (box.notes) info.push(["Notas", box.notes]);

  return (
    <>
      <div className="mb-4"><Link href="/inventario" className="text-sm font-semibold text-brand-700 hover:underline">← Inventario</Link></div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm font-bold text-brand-800">{box.id}</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{box.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={box.effective_status} />
            {box.is_urgent && <UrgentBadge />}
            {box.held_incident_id && <HeldBadge />}
            {box.ownership === "external" && <Badge tone="indigo">Externa</Badge>}
            {!box.is_operational && <Badge tone="red">No operativa</Badge>}
            {box.in_machine_name && <Badge tone="violet">En {box.in_machine_name}</Badge>}
          </div>
        </div>
        <RealtimeRefresh tables={["instruments", "movements"]} />
      </div>

      <HeldBoxNotice box={box} />

      {box.is_urgent && (
        <p className="mb-4 rounded-xl border-2 border-red-500 bg-red-50 px-4 py-3 text-sm text-red-800">
          <strong>Reproceso urgente</strong>
          {box.urgent_set_by_name && <> · marcada por {box.urgent_set_by_name}</>} · {formatDateTime(box.urgent_set_at)}
          {box.urgent_reason && <> · «{box.urgent_reason}»</>}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
        <div className="space-y-5">
          <Card className="p-4"><BoxActions box={box} latestMove={history[0] ?? null} /></Card>
          <Card className="p-4">
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {info.map(([k, v]) => (
                <div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{k}</dt><dd className="mt-0.5 text-sm text-slate-900">{v}</dd></div>
              ))}
            </dl>
          </Card>
        </div>
        <Card className="flex flex-col items-center gap-3 p-4 text-center">
          <QrSvg value={box.id} className="h-44 w-44" />
          <p className="font-mono text-sm font-bold">{box.id}</p>
          <ButtonLink href={`/etiquetas/hoja?id=${encodeURIComponent(box.id)}`} variant="secondary" size="sm"><PrinterIcon width={16} height={16} /> Imprimir etiqueta</ButtonLink>
        </Card>
      </div>

      <h2 className="mb-2 mt-8 text-sm font-bold uppercase tracking-wide text-slate-500">Historial de trazabilidad</h2>
      <Card className="p-2 sm:p-4">
        {history.length === 0 ? <p className="p-3 text-sm text-slate-500">Sin movimientos.</p> : (
          <ol className="relative ml-3 border-l-2 border-slate-200">
            {history.map((m) => (
              <li key={m.id} className="relative mb-4 pl-5 last:mb-0">
                <span className={`absolute -left-[7px] top-1.5 h-3 w-3 rounded-full ring-2 ring-card ${m.action === "correction" ? "bg-amber-500" : m.is_urgent || m.action === "hold" ? "bg-red-500" : "bg-brand-500"}`} />
                <p className="text-sm font-semibold text-slate-900">
                  {ACTION_LABELS[m.action]}
                  {m.to_location_name && m.from_location_id !== m.to_location_id && (<span className="font-normal text-slate-700"> · {m.from_location_name ? `${m.from_location_name} → ` : ""}{m.to_location_name}</span>)}
                </p>
                <p className="text-xs text-slate-500">{formatDateTime(m.created_at)} · {m.operator_name}{m.machine_name ? ` · ${m.machine_name}` : ""}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {m.is_urgent && m.action !== "urgent_off" && <Badge tone="red">Urgente</Badge>}
                  {m.action === "hold" && <Badge tone="red">Retenida</Badge>}
                  {m.out_of_sequence && <Badge tone="amber">Salto de etapa</Badge>}
                  {m.was_corrected && <Badge tone="amber">Corregido después</Badge>}
                </div>
                {m.notes && <p className="mt-1 text-sm text-slate-600">«{m.notes}»</p>}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
