import Link from "next/link";
import { Elapsed } from "@/components/elapsed";
import { BoltIcon, AlertIcon } from "@/components/icons";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { Badge, Card, KindBadge, PageHeader, UrgentBadge } from "@/components/ui";
import { ACTION_LABELS, FLOW_KINDS, KIND_META, MACHINE_TYPE_LABELS, MACHINE_TYPES, TONE_CLASSES } from "@/lib/labels";
import { requireActive } from "@/lib/session";
import type { InstrumentOverview, LocationCount, MachineOverview, MovementRow } from "@/lib/types";
import { cn, formatDate, formatDateTime } from "@/lib/utils";

export const metadata = { title: "Panel" };

export default async function DashboardPage() {
  const { supabase } = await requireActive();
  const now = new Date();
  const in7 = new Date(now.getTime() + 7 * 86_400_000);

  const [counts, urgent, machines, expired, expiring, recent] = await Promise.all([
    supabase.from("location_counts").select("*").order("sort_order"),
    supabase.from("instrument_overview").select("*").eq("is_urgent", true).order("urgent_set_at", { ascending: true }).limit(30),
    supabase.from("machine_overview").select("*").order("name"),
    supabase.from("instrument_overview").select("id", { count: "exact", head: true }).eq("status", "sterile").lt("expires_at", now.toISOString()),
    supabase.from("instrument_overview").select("id, name, expires_at, location_name").eq("status", "sterile")
      .gte("expires_at", now.toISOString()).lte("expires_at", in7.toISOString()).order("expires_at").limit(6),
    supabase.from("movement_history").select("*").order("created_at", { ascending: false }).limit(8),
  ]);

  const locs = (counts.data ?? []) as LocationCount[];
  const urgentBoxes = (urgent.data ?? []) as InstrumentOverview[];
  const machineList = (machines.data ?? []) as MachineOverview[];
  const recentMoves = (recent.data ?? []) as MovementRow[];
  const expiringList = (expiring.data ?? []) as Array<{ id: string; name: string; expires_at: string; location_name: string | null }>;
  const expiredCount = expired.count ?? 0;

  const flow = locs.filter((l) => FLOW_KINDS.includes(l.kind));
  const rooms = locs.filter((l) => l.kind === "or_room");
  const outOfService = locs.find((l) => l.kind === "out_of_service");
  const total = locs.reduce((s, l) => s + Number(l.total), 0);
  const byType = MACHINE_TYPES.map((t) => ({ type: t, list: machineList.filter((m) => m.type === t) })).filter((g) => g.list.length);

  return (
    <>
      <PageHeader
        title="Panel de trazabilidad"
        subtitle={`${total} cajas en el sistema`}
        actions={<RealtimeRefresh tables={["instruments", "movements", "machines", "machine_cycles"]} />}
      />

      {/* Reproceso urgente */}
      {urgentBoxes.length > 0 ? (
        <section aria-labelledby="urg" className="mb-6 rounded-xl border-2 border-red-500 bg-red-50 p-4">
          <h2 id="urg" className="mb-3 flex items-center gap-2 text-lg font-extrabold text-red-700">
            <BoltIcon /> Reproceso URGENTE ({urgentBoxes.length})
          </h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {urgentBoxes.map((b) => (
              <li key={b.id}>
                <Link href={`/inventario/${encodeURIComponent(b.id)}`} className="block rounded-lg bg-white p-3 shadow-sm ring-1 ring-red-200 hover:ring-red-400">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-slate-900">
                      <span className="font-mono text-sm text-red-700">{b.id}</span> {b.name}
                    </p>
                    <UrgentBadge />
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-700">
                    Ahora: <strong>{b.location_name}</strong>
                    {b.in_machine_name && <Badge tone="violet">en {b.in_machine_name}</Badge>}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Esperando hace <strong><Elapsed since={b.urgent_set_at} /></strong>
                    {b.urgent_set_by_name && <> · marcó {b.urgent_set_by_name}</>}
                    {b.urgent_reason && <> · «{b.urgent_reason}»</>}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="mb-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
          No hay cajas pendientes de reproceso urgente.
        </p>
      )}

      {/* Flujo de esterilización */}
      <section className="mb-6" aria-labelledby="flow">
        <h2 id="flow" className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">Dónde están las cajas</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {flow.map((l) => (
            <Link key={l.location_id} href={`/inventario?loc=${l.code}`}
              className={cn("rounded-xl p-3.5 ring-1 transition hover:shadow-md", TONE_CLASSES[KIND_META[l.kind].tone])}>
              <p className="text-xs font-semibold leading-tight">{l.name}</p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums">{l.total}</p>
              {Number(l.urgent) > 0 && <p className="text-xs font-bold text-red-700">{l.urgent} urgente{Number(l.urgent) > 1 ? "s" : ""}</p>}
            </Link>
          ))}
        </div>
      </section>

      {/* Pabellones */}
      <section className="mb-6" aria-labelledby="or">
        <h2 id="or" className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">Pabellones</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {rooms.map((l) => (
            <Link key={l.location_id} href={`/inventario?loc=${l.code}`}
              className={cn("rounded-xl bg-white p-3 text-center shadow-sm ring-1 transition hover:shadow-md", Number(l.total) > 0 ? "ring-brand-400" : "ring-slate-200")}>
              <p className="text-xs font-semibold text-slate-600">{l.name.replace("Pabellón ", "PAB ")}</p>
              <p className={cn("text-2xl font-extrabold tabular-nums", Number(l.total) > 0 ? "text-brand-700" : "text-slate-300")}>{l.total}</p>
            </Link>
          ))}
        </div>
        {outOfService && Number(outOfService.total) > 0 && (
          <p className="mt-2 text-sm text-slate-600">
            <Link href="/inventario?status=out_of_service" className="font-semibold underline">{outOfService.total} caja(s) fuera de servicio</Link>
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Equipos */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Equipos disponibles</h2>
            <Link href="/equipos" className="text-sm font-semibold text-brand-700 hover:underline">Ver equipos</Link>
          </div>
          {byType.length === 0 ? (
            <p className="text-sm text-slate-500">Aún no hay equipos registrados. Agrégalos en «Equipos».</p>
          ) : (
            <ul className="space-y-3">
              {byType.map(({ type, list }) => {
                const free = list.filter((m) => m.status === "available").length;
                return (
                  <li key={type}>
                    <div className="flex items-baseline justify-between">
                      <span className="font-semibold text-slate-800">{MACHINE_TYPE_LABELS[type].many}</span>
                      <span className="text-sm text-slate-600"><strong className="text-xl text-slate-900 tabular-nums">{free}</strong> de {list.length} disponibles</span>
                    </div>
                    <div className="mt-1.5 flex gap-1.5">
                      {list.map((m) => (
                        <span key={m.id} title={`${m.name}: ${m.status === "available" ? "disponible" : m.status === "in_use" ? "en uso" : "no disponible"}`}
                          className={cn("h-2.5 flex-1 rounded-full", m.status === "available" ? "bg-emerald-500" : m.status === "in_use" ? "bg-violet-500" : "bg-amber-400")} />
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Vigencia */}
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Vigencia de esterilización</h2>
          {expiredCount > 0 && (
            <Link href="/inventario?status=expired" className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100">
              <AlertIcon width={18} height={18} /> {expiredCount} caja(s) con esterilización vencida
            </Link>
          )}
          {expiringList.length === 0 ? (
            <p className="text-sm text-slate-500">Ninguna caja vence en los próximos 7 días.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {expiringList.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 py-1.5">
                  <Link href={`/inventario/${encodeURIComponent(b.id)}`} className="min-w-0 truncate hover:underline">
                    <span className="font-mono text-xs font-bold text-brand-800">{b.id}</span> {b.name}
                  </Link>
                  <span className="shrink-0 text-xs font-semibold text-amber-700">vence {formatDate(b.expires_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Últimos movimientos */}
      <Card className="mt-6 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Últimos movimientos</h2>
          <Link href="/historial" className="text-sm font-semibold text-brand-700 hover:underline">Ver historial</Link>
        </div>
        {recentMoves.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay movimientos.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {recentMoves.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                <span className="min-w-0">
                  <Link href={`/inventario/${encodeURIComponent(m.instrument_id)}`} className="font-semibold hover:underline">
                    <span className="font-mono text-xs text-brand-800">{m.instrument_id}</span> {m.instrument_name}
                  </Link>
                  <span className="text-slate-600"> · {ACTION_LABELS[m.action]}{m.to_location_name && m.from_location_id !== m.to_location_id ? ` → ${m.to_location_name}` : ""}</span>
                </span>
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  {m.to_location_kind && <KindBadge kind={m.to_location_kind} />}
                  {m.operator_name} · {formatDateTime(m.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
