import Link from "next/link";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { Badge, Button, ButtonLink, Card, EmptyState, PageHeader, inputClass } from "@/components/ui";
import { ACTION_LABELS } from "@/lib/labels";
import { PAGE_SIZE, santiagoDayBoundary } from "@/lib/queries";
import { getLocations, requireActive } from "@/lib/session";
import type { MovementAction, MovementRow } from "@/lib/types";
import { first, formatDateTime, sanitizeSearch } from "@/lib/utils";

export const metadata = { title: "Historial" };
type SP = Promise<Record<string, string | string[] | undefined>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function HistoryPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { supabase } = await requireActive();
  const f = {
    q: first(sp.q), operator: first(sp.operator), loc: first(sp.loc), action: first(sp.action),
    from: first(sp.from), to: first(sp.to),
  };
  const page = Math.max(1, Number(first(sp.page)) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  let query = supabase.from("movement_history").select("*", { count: "exact" });
  const q = sanitizeSearch(f.q);
  if (q) query = query.or(`instrument_id.ilike.%${q}%,instrument_name.ilike.%${q}%`);
  const op = sanitizeSearch(f.operator);
  if (op) query = query.ilike("operator_name", `%${op}%`);
  if (f.loc && UUID.test(f.loc)) query = query.or(`to_location_id.eq.${f.loc},from_location_id.eq.${f.loc}`);
  if (f.action && f.action in ACTION_LABELS) query = query.eq("action", f.action);
  const fromIso = f.from ? santiagoDayBoundary(f.from) : null;
  const toIso = f.to ? santiagoDayBoundary(f.to, true) : null;
  if (fromIso) query = query.gte("created_at", fromIso);
  if (toIso) query = query.lte("created_at", toIso);

  const [res, locations] = await Promise.all([
    query.order("created_at", { ascending: false }).range(offset, offset + PAGE_SIZE - 1),
    getLocations(supabase),
  ]);
  const rows = (res.data ?? []) as MovementRow[];
  const total = res.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const qs = (overrides: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...overrides })) if (v) p.set(k, String(v));
    return p.toString();
  };

  return (
    <>
      <PageHeader
        title="Historial de movimientos"
        subtitle={`${total} registro${total === 1 ? "" : "s"}. Nada se borra: las correcciones quedan como nuevos registros.`}
        actions={<RealtimeRefresh tables={["movements"]} />}
      />

      <Card className="mb-5 p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input name="q" defaultValue={f.q} placeholder="Código o nombre de caja…" className={inputClass} aria-label="Caja" />
          <input name="operator" defaultValue={f.operator} placeholder="Persona que registró…" className={inputClass} aria-label="Persona" />
          <select name="loc" defaultValue={f.loc ?? ""} className={inputClass} aria-label="Ubicación">
            <option value="">Todas las ubicaciones</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <select name="action" defaultValue={f.action ?? ""} className={inputClass} aria-label="Acción">
            <option value="">Todas las acciones</option>
            {Object.entries(ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <label className="text-sm text-slate-600">Desde<input type="date" name="from" defaultValue={f.from} className={`${inputClass} mt-1`} /></label>
          <label className="text-sm text-slate-600">Hasta<input type="date" name="to" defaultValue={f.to} className={`${inputClass} mt-1`} /></label>
          <div className="flex items-end gap-2 sm:col-span-2">
            <Button type="submit">Filtrar</Button>
            <ButtonLink href="/historial" variant="ghost">Limpiar</ButtonLink>
          </div>
        </form>
      </Card>

      {rows.length === 0 ? (
        <EmptyState title="Sin movimientos con esos filtros" />
      ) : (
        <>
          <Card className="hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr><th className="px-4 py-2.5">Fecha</th><th className="px-4 py-2.5">Caja</th><th className="px-4 py-2.5">Acción</th><th className="px-4 py-2.5">Movimiento</th><th className="px-4 py-2.5">Registró</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((m) => (
                  <tr key={m.id} className={m.is_urgent && m.action !== "urgent_off" ? "bg-red-50/50" : undefined}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{formatDateTime(m.created_at)}</td>
                    <td className="px-4 py-2.5"><Link href={`/inventario/${encodeURIComponent(m.instrument_id)}`} className="font-mono text-xs font-bold text-brand-800 hover:underline">{m.instrument_id}</Link><span className="block max-w-64 truncate text-xs text-slate-500">{m.instrument_name}</span></td>
                    <td className="px-4 py-2.5"><Flags m={m} /></td>
                    <td className="px-4 py-2.5">{m.from_location_name && m.from_location_id !== m.to_location_id ? `${m.from_location_name} → ` : ""}{m.to_location_name ?? "—"}{m.machine_name && <span className="block text-xs text-violet-700">{m.machine_name}</span>}{m.notes && <span className="block text-xs text-slate-500">«{m.notes}»</span>}</td>
                    <td className="px-4 py-2.5">{m.operator_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <ul className="space-y-2 md:hidden">
            {rows.map((m) => (
              <li key={m.id}>
                <Card className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/inventario/${encodeURIComponent(m.instrument_id)}`} className="min-w-0"><span className="font-mono text-xs font-bold text-brand-800">{m.instrument_id}</span><span className="block truncate text-sm font-medium text-slate-900">{m.instrument_name}</span></Link>
                    <span className="shrink-0 text-xs text-slate-500">{formatDateTime(m.created_at)}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-800">{m.from_location_name && m.from_location_id !== m.to_location_id ? `${m.from_location_name} → ` : ""}{m.to_location_name ?? "—"}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1"><Flags m={m} /><span className="text-xs text-slate-500">· {m.operator_name}</span></div>
                  {m.notes && <p className="mt-1 text-xs text-slate-500">«{m.notes}»</p>}
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      {pages > 1 && (
        <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Paginación">
          {page > 1 ? <Link className="font-semibold text-brand-700 hover:underline" href={`/historial?${qs({ page: String(page - 1) })}`}>← Anterior</Link> : <span />}
          <span className="text-slate-600">Página {page} de {pages}</span>
          {page < pages ? <Link className="font-semibold text-brand-700 hover:underline" href={`/historial?${qs({ page: String(page + 1) })}`}>Siguiente →</Link> : <span />}
        </nav>
      )}
    </>
  );
}

function Flags({ m }: { m: MovementRow }) {
  const tone = (a: MovementAction) => (a === "correction" ? "amber" : a === "urgent_on" || a === "hold" ? "red" : "slate");
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge tone={tone(m.action)}>{ACTION_LABELS[m.action]}</Badge>
      {m.is_urgent && m.action !== "urgent_off" && <Badge tone="red">Urgente</Badge>}
      {m.out_of_sequence && <Badge tone="amber">Salto de etapa</Badge>}
      {m.was_corrected && <Badge tone="amber">Corregido</Badge>}
    </span>
  );
}
