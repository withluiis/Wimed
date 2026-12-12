import Link from "next/link";
import { Collapsible } from "@/components/collapsible";
import { Elapsed } from "@/components/elapsed";
import { AlertIcon, BoltIcon, CheckCircleIcon, SearchIcon, ScanIcon } from "@/components/icons";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { Badge, Card, KindBadge, PageHeader, UrgentBadge } from "@/components/ui";
import {
  ACTION_LABELS, FLOW_KINDS, KIND_META, MACHINE_STATUS_META, MACHINE_TYPE_LABELS, TONE_ACCENT,
} from "@/lib/labels";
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
  const unavailable = machineList.filter((m) => m.status === "maintenance" || m.status === "out_of_service");

  // Prioridad 1: alertas críticas (esterilización vencida, equipos fuera de servicio).
  const alerts: Array<{ key: string; text: string; href: string; tone: "amber" | "slate" }> = [];
  if (expiredCount > 0) alerts.push({ key: "exp", text: `${expiredCount} caja(s) con esterilización vencida`, href: "/inventario?status=expired", tone: "amber" });
  if (unavailable.length > 0) alerts.push({ key: "mach", text: `${unavailable.length} equipo(s) no disponible(s): ${unavailable.map((m) => m.name).join(", ")}`, href: "/equipos", tone: "slate" });
  const allClear = alerts.length === 0 && urgentBoxes.length === 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Panel"
        subtitle={`${total} cajas en el sistema`}
        actions={<RealtimeRefresh tables={["instruments", "movements", "machines", "machine_cycles"]} />}
      />

      {/* 1 · Alertas críticas */}
      {allClear ? (
        <p className="rise flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm font-medium text-emerald-800 ring-1 ring-emerald-500/25">
          <CheckCircleIcon width={18} height={18} /> Todo en orden · sin alertas ni reprocesos urgentes
        </p>
      ) : (
        <>
          {alerts.length > 0 && (
            <ul className="space-y-2" aria-label="Alertas críticas">
              {alerts.map((a) => (
                <li key={a.key}>
                  <Link
                    href={a.href}
                    className={cn(
                      "lift flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold ring-1",
                      a.tone === "amber" ? "bg-amber-500/10 text-amber-800 ring-amber-500/30" : "bg-slate-500/10 text-slate-700 ring-slate-500/30",
                    )}
                  >
                    <AlertIcon width={18} height={18} className="shrink-0" /> <span className="min-w-0 flex-1">{a.text}</span> <span aria-hidden>→</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {/* 2 · Reproceso urgente */}
          {urgentBoxes.length > 0 ? (
            <section aria-labelledby="urg" className="rounded-xl bg-red-500/[0.07] p-3.5 ring-1 ring-red-500/30">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h2 id="urg" className="flex items-center gap-2 text-sm font-bold text-red-700">
                  <BoltIcon width={18} height={18} /> Reproceso urgente
                  <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-xs tabular-nums">{urgentBoxes.length}</span>
                </h2>
                <Link href="/inventario?urgent=1" className="text-xs font-semibold text-red-700 hover:underline">Ver listado</Link>
              </div>
              <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {urgentBoxes.map((b, i) => (
                  <li key={b.id} className={i >= 2 ? "hidden md:block" : undefined}>
                    <Link href={`/inventario/${encodeURIComponent(b.id)}`} className="lift block rounded-lg bg-card px-3 py-2.5 ring-1 ring-slate-200 hover:ring-red-500/50">
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-sm font-semibold text-slate-900">
                          <span className="font-mono text-xs text-red-700">{b.id}</span> {b.name}
                        </p>
                        <UrgentBadge />
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                        <strong className="font-semibold text-slate-800">{b.location_name}</strong>
                        {b.in_machine_name && <Badge tone="blue">en {b.in_machine_name}</Badge>}
                        <span className="text-slate-500">· hace <Elapsed since={b.urgent_set_at} /></span>
                      </p>
                      {b.urgent_reason && <p className="mt-0.5 hidden truncate text-xs text-slate-500 md:block">«{b.urgent_reason}»</p>}
                    </Link>
                  </li>
                ))}
              </ul>
              {urgentBoxes.length > 2 && (
                <Link href="/inventario?urgent=1" className="mt-2 block text-center text-sm font-semibold text-red-700 md:hidden">
                  Ver las {urgentBoxes.length} urgentes →
                </Link>
              )}
            </section>
          ) : (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-800 ring-1 ring-emerald-500/25">
              <CheckCircleIcon width={16} height={16} /> Sin reprocesos urgentes
            </p>
          )}
        </>
      )}

      {/* 3 · Trazar una caja */}
      <Link
        href="/trazar"
        className="btn-aqua lift flex items-center gap-3.5 rounded-2xl px-4 py-3.5 text-white sm:px-5 sm:py-4"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15"><SearchIcon width={22} height={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold leading-tight sm:text-lg">Trazar una caja</span>
          <span className="block truncate text-xs text-white/80 sm:text-sm">Nombre, código o QR<span className="hidden sm:inline"> · solo consulta</span></span>
        </span>
        <ScanIcon width={22} height={22} className="shrink-0 text-white/80" />
      </Link>

      {/* 4 · Equipos */}
      <section aria-labelledby="eq">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="eq" className="text-xs font-bold uppercase tracking-wider text-slate-500">Equipos</h2>
          <Link href="/equipos" className="text-xs font-semibold text-brand-700 hover:underline">Ver tablero</Link>
        </div>
        {machineList.length === 0 ? (
          <Card className="p-4 text-sm text-slate-500">Aún no hay equipos registrados. Agrégalos en «Equipos».</Card>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {machineList.map((m) => {
              const meta = MACHINE_STATUS_META[m.status];
              const accent = TONE_ACCENT[meta.tone];
              return (
                <li key={m.id}>
                  <Link href="/equipos" className="lift block rounded-xl bg-card p-3 ring-1 ring-slate-200/80 hover:ring-brand-500/40">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{m.name}</p>
                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", accent.dot, m.status === "in_use" && "pulse-urgent")} aria-hidden />
                    </div>
                    <p className="text-[11px] text-slate-500">{MACHINE_TYPE_LABELS[m.type].one}</p>
                    <p className={cn("mt-1.5 text-xs font-semibold", accent.text)}>{meta.label}</p>
                    <p className="text-[11px] text-slate-500">
                      {m.status === "in_use"
                        ? <>{m.items_count} caja{Number(m.items_count) === 1 ? "" : "s"} · <Elapsed since={m.cycle_started_at} /></>
                        : "Sin carga"}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 5 · Ubicación de las cajas */}
      <section aria-labelledby="flow">
        <h2 id="flow" className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Dónde están las cajas</h2>
        <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {flow.map((l) => {
            const accent = TONE_ACCENT[KIND_META[l.kind].tone];
            return (
              <li key={l.location_id}>
                <Link href={`/inventario?loc=${l.code}`} className="lift flex h-full items-center justify-between gap-2 rounded-xl bg-card px-3 py-2.5 ring-1 ring-slate-200/80 hover:ring-brand-500/40 md:flex-col md:items-start md:justify-start">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", accent.dot)} aria-hidden />
                    <span className="min-w-0 text-[13px] font-medium leading-tight text-slate-700">{l.name}</span>
                  </span>
                  <span className="flex items-baseline gap-1.5">
                    <span className="text-xl font-bold tabular-nums text-slate-900">{l.total}</span>
                    {Number(l.urgent) > 0 && <span className="text-[11px] font-bold text-red-700">{l.urgent}⚡</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* 6 · Pabellones */}
      <section aria-labelledby="or">
        <h2 id="or" className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Pabellones</h2>
        <ul className="grid grid-cols-4 gap-2 xl:grid-cols-8">
          {rooms.map((l) => (
            <li key={l.location_id}>
              <Link
                href={`/inventario?loc=${l.code}`}
                className={cn("lift block rounded-xl bg-card px-1 py-2 text-center ring-1", Number(l.total) > 0 ? "ring-brand-500/50" : "ring-slate-200/80")}
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{l.name.replace("Pabellón ", "PAB ").replace(/\s*\(.*\)/, "")}</p>
                <p className={cn("text-xl font-bold tabular-nums", Number(l.total) > 0 ? "text-brand-700" : "text-slate-300")}>{l.total}</p>
              </Link>
            </li>
          ))}
        </ul>
        {outOfService && Number(outOfService.total) > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            <Link href="/inventario?status=out_of_service" className="font-semibold text-slate-600 underline">{outOfService.total} caja(s) fuera de servicio</Link>
          </p>
        )}
      </section>

      {/* 7 · Vigencia de esterilización */}
      <Collapsible title="Vigencia de esterilización" badge={expiredCount > 0 ? <Badge tone="amber">{expiredCount} vencida(s)</Badge> : undefined}>
        {expiredCount > 0 && (
          <Link href="/inventario?status=expired" className="mb-3 flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-800 ring-1 ring-amber-500/30">
            <AlertIcon width={16} height={16} /> {expiredCount} caja(s) con esterilización vencida
          </Link>
        )}
        {expiringList.length === 0 ? (
          <p className="text-sm text-slate-500">Ninguna caja vence en los próximos 7 días.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {expiringList.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 py-1.5">
                <Link href={`/inventario/${encodeURIComponent(b.id)}`} className="min-w-0 truncate hover:underline">
                  <span className="font-mono text-xs font-bold text-brand-700">{b.id}</span> {b.name}
                </Link>
                <span className="shrink-0 text-xs font-semibold text-amber-700">vence {formatDate(b.expires_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Collapsible>

      {/* 8 · Últimos movimientos */}
      <Collapsible title="Últimos movimientos" action={<Link href="/historial" className="text-xs font-semibold text-brand-700 hover:underline">Ver historial</Link>}>
        {recentMoves.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay movimientos.</p>
        ) : (
          <>
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="pb-2 pr-3 font-semibold">Hora</th>
                  <th className="pb-2 pr-3 font-semibold">Caja</th>
                  <th className="pb-2 pr-3 font-semibold">Movimiento</th>
                  <th className="pb-2 pr-3 font-semibold">Destino</th>
                  <th className="pb-2 font-semibold">Operador</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentMoves.map((m) => (
                  <tr key={m.id} className="transition hover:bg-slate-50">
                    <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{formatDateTime(m.created_at)}</td>
                    <td className="py-2 pr-3">
                      <Link href={`/inventario/${encodeURIComponent(m.instrument_id)}`} className="font-semibold hover:underline">
                        <span className="font-mono text-xs text-brand-700">{m.instrument_id}</span> {m.instrument_name}
                      </Link>
                    </td>
                    <td className="py-2 pr-3 text-slate-600">{ACTION_LABELS[m.action]}</td>
                    <td className="py-2 pr-3">{m.to_location_kind ? <KindBadge kind={m.to_location_kind} /> : <span className="text-slate-400">—</span>}</td>
                    <td className="py-2 text-slate-600">{m.operator_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-slate-100 text-sm md:hidden">
              {recentMoves.map((m) => (
                <li key={m.id} className="py-2">
                  <Link href={`/inventario/${encodeURIComponent(m.instrument_id)}`} className="font-semibold hover:underline">
                    <span className="font-mono text-xs text-brand-700">{m.instrument_id}</span> {m.instrument_name}
                  </Link>
                  <p className="text-xs text-slate-600">{ACTION_LABELS[m.action]}{m.to_location_name && m.from_location_id !== m.to_location_id ? ` → ${m.to_location_name}` : ""}</p>
                  <p className="text-[11px] text-slate-500">{m.operator_name} · {formatDateTime(m.created_at)}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </Collapsible>
    </div>
  );
}
