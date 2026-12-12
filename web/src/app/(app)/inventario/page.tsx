import Link from "next/link";
import { PageHeader, ButtonLink, Card, EmptyState, UrgentBadge, StatusBadge, Badge, HeldBadge, inputClass, Button } from "@/components/ui";
import { BoxSummary } from "@/components/box-summary";
import { ExpiryText } from "@/components/box-summary";
import { PlusIcon, PrinterIcon } from "@/components/icons";
import { PAGE_SIZE, instrumentQuery, type InstrumentFilters } from "@/lib/queries";
import { getLocations, requireActive } from "@/lib/session";
import { STATUS_META } from "@/lib/labels";
import { isStaff } from "@/lib/flow";
import { first } from "@/lib/utils";
import type { InstrumentOverview, Provider } from "@/lib/types";

export const metadata = { title: "Inventario" };
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function InventoryPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { supabase, profile } = await requireActive();
  const filters: InstrumentFilters = {
    q: first(sp.q), loc: first(sp.loc), status: first(sp.status), own: first(sp.own),
    provider: first(sp.provider), spec: first(sp.spec), urgent: first(sp.urgent), held: first(sp.held),
  };
  const page = Math.max(1, Number(first(sp.page)) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const [list, locations, specs, providers] = await Promise.all([
    instrumentQuery(supabase, filters, { count: "exact" }).order("is_urgent", { ascending: false }).order("id").range(from, from + PAGE_SIZE - 1),
    getLocations(supabase),
    supabase.from("instruments").select("specialty").not("specialty", "is", null).limit(1000),
    supabase.from("providers").select("id, name").order("name"),
  ]);

  const rows = (list.data ?? []) as InstrumentOverview[];
  const total = list.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const specialties = [...new Set(((specs.data ?? []) as Array<{ specialty: string }>).map((s) => s.specialty))].sort((a, b) => a.localeCompare(b, "es"));
  const providerList = (providers.data ?? []) as Pick<Provider, "id" | "name">[];

  const qs = (overrides: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filters, ...overrides })) if (v) p.set(k, String(v));
    return p.toString();
  };
  const labelsHref = `/etiquetas/hoja?${qs({ page: undefined })}`;

  return (
    <>
      <PageHeader
        title="Inventario"
        subtitle={`${total} caja${total === 1 ? "" : "s"}${Object.values(filters).some(Boolean) ? " con estos filtros" : ""}`}
        actions={
          <>
            <ButtonLink href={labelsHref} variant="secondary"><PrinterIcon /> Etiquetas QR</ButtonLink>
            {isStaff(profile.role) && <ButtonLink href="/inventario/nueva"><PlusIcon /> Nueva caja</ButtonLink>}
          </>
        }
      />

      <Card className="mb-5 p-4">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" method="get">
          <input name="q" defaultValue={filters.q} placeholder="Buscar por código o nombre…" className={`${inputClass} sm:col-span-2`} aria-label="Buscar" />
          <select name="loc" defaultValue={filters.loc ?? ""} className={inputClass} aria-label="Ubicación">
            <option value="">Todas las ubicaciones</option>
            {locations.map((l) => <option key={l.id} value={l.code}>{l.name}</option>)}
          </select>
          <select name="status" defaultValue={filters.status ?? ""} className={inputClass} aria-label="Estado">
            <option value="">Todos los estados</option>
            {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <select name="spec" defaultValue={filters.spec ?? ""} className={inputClass} aria-label="Especialidad">
            <option value="">Todas las especialidades</option>
            {specialties.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select name="own" defaultValue={filters.own ?? ""} className={inputClass} aria-label="Origen">
            <option value="">Propias y externas</option>
            <option value="own">Solo propias</option>
            <option value="external">Solo externas (proveedores)</option>
          </select>
          <select name="provider" defaultValue={filters.provider ?? ""} className={inputClass} aria-label="Proveedor">
            <option value="">Todos los proveedores</option>
            {providerList.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" name="urgent" value="1" defaultChecked={filters.urgent === "1"} className="h-5 w-5 rounded text-red-600" /> Solo urgentes
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" name="held" value="1" defaultChecked={filters.held === "1"} className="h-5 w-5 rounded text-red-600" /> Solo retenidas por incidente
          </label>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit">Filtrar</Button>
            <ButtonLink href="/inventario" variant="ghost">Limpiar</ButtonLink>
          </div>
        </form>
      </Card>

      {rows.length === 0 ? (
        <EmptyState title="No hay cajas con esos filtros">Prueba con otra búsqueda o limpia los filtros.</EmptyState>
      ) : (
        <>
          {/* Tabla (computador) */}
          <Card className="hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr><th className="px-4 py-2.5">Código</th><th className="px-4 py-2.5">Caja</th><th className="px-4 py-2.5">Ubicación</th><th className="px-4 py-2.5">Estado</th><th className="px-4 py-2.5">Vigencia</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((b) => (
                  <tr key={b.id} className={b.is_urgent || b.held_incident_id ? "bg-red-50/60" : "hover:bg-slate-50"}>
                    <td className="px-4 py-2.5 font-mono text-xs font-bold text-brand-800"><Link href={`/inventario/${encodeURIComponent(b.id)}`} className="hover:underline">{b.id}</Link></td>
                    <td className="px-4 py-2.5">
                      <span className="font-medium text-slate-900">{b.name}</span>
                      <span className="block text-xs text-slate-500">{b.specialty}{b.ownership === "external" ? ` · Externa: ${b.provider_name}` : ""}</span>
                    </td>
                    <td className="px-4 py-2.5">{b.location_name ?? "—"}{b.in_machine_name && <span className="block text-xs text-violet-700">en {b.in_machine_name}</span>}</td>
                    <td className="px-4 py-2.5"><div className="flex flex-wrap items-center gap-1"><StatusBadge status={b.effective_status} />{b.is_urgent && <UrgentBadge />}{b.held_incident_id && <HeldBadge />}{!b.is_operational && <Badge tone="red">No operativa</Badge>}</div></td>
                    <td className="px-4 py-2.5"><ExpiryText box={b} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {/* Tarjetas (teléfono) */}
          <ul className="space-y-2 md:hidden">
            {rows.map((b) => (
              <li key={b.id}><Card className={`p-3.5 ${b.is_urgent || b.held_incident_id ? "ring-2 ring-red-400" : ""}`}><BoxSummary box={b} href={`/inventario/${encodeURIComponent(b.id)}`} /></Card></li>
            ))}
          </ul>
        </>
      )}

      {pages > 1 && (
        <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Paginación">
          {page > 1 ? <Link className="font-semibold text-brand-700 hover:underline" href={`/inventario?${qs({ page: String(page - 1) })}`}>← Anterior</Link> : <span />}
          <span className="text-slate-600">Página {page} de {pages}</span>
          {page < pages ? <Link className="font-semibold text-brand-700 hover:underline" href={`/inventario?${qs({ page: String(page + 1) })}`}>Siguiente →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
