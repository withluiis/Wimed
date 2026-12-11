import { PageHeader, Card, Button, EmptyState, inputClass, ButtonLink } from "@/components/ui";
import { PrinterIcon } from "@/components/icons";
import { instrumentQuery } from "@/lib/queries";
import { getLocations, requireActive } from "@/lib/session";
import type { InstrumentOverview } from "@/lib/types";
import { first } from "@/lib/utils";

export const metadata = { title: "Etiquetas QR" };
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function LabelsPickerPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { supabase } = await requireActive();
  const q = first(sp.q);
  const loc = first(sp.loc);
  const own = first(sp.own);
  const [res, locations] = await Promise.all([
    instrumentQuery(supabase, { q, loc, own }).order("id").limit(300),
    getLocations(supabase),
  ]);
  const rows = (res.data ?? []) as InstrumentOverview[];

  return (
    <>
      <PageHeader title="Etiquetas QR" subtitle="Elige las cajas, imprime la hoja y pega cada QR en la caja o en su listado." />
      <Card className="mb-5 p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-4">
          <input name="q" defaultValue={q} placeholder="Código o nombre…" className={`${inputClass} sm:col-span-2`} aria-label="Buscar" />
          <select name="loc" defaultValue={loc ?? ""} className={inputClass} aria-label="Ubicación">
            <option value="">Todas las ubicaciones</option>
            {locations.map((l) => <option key={l.id} value={l.code}>{l.name}</option>)}
          </select>
          <select name="own" defaultValue={own ?? ""} className={inputClass} aria-label="Origen">
            <option value="">Propias y externas</option>
            <option value="own">Propias</option>
            <option value="external">Externas</option>
          </select>
          <div className="flex gap-2 sm:col-span-4"><Button type="submit" variant="secondary">Buscar</Button><ButtonLink href="/etiquetas" variant="ghost">Limpiar</ButtonLink></div>
        </form>
      </Card>

      {rows.length === 0 ? <EmptyState title="Sin cajas con esos filtros" /> : (
        <form action="/etiquetas/hoja" method="get">
          <div className="sticky top-0 z-10 -mx-1 mb-3 flex flex-wrap items-center gap-2 bg-slate-50/95 px-1 py-2 backdrop-blur">
            <Button type="submit"><PrinterIcon /> Generar hoja con las marcadas</Button>
            <ButtonLink variant="secondary" href={`/etiquetas/hoja?${new URLSearchParams(Object.entries({ q, loc, own }).filter(([, v]) => v) as Array<[string, string]>).toString()}`}>Imprimir todas las de esta búsqueda ({rows.length})</ButtonLink>
            <label className="ml-auto flex items-center gap-2 text-sm text-slate-700">
              Tamaño
              <select name="size" className={`${inputClass} w-auto py-1.5`} defaultValue="a4">
                <option value="a4">Hoja A4 (grilla)</option>
                <option value="small">Etiqueta 50 × 30 mm</option>
              </select>
            </label>
          </div>
          <Card className="divide-y divide-slate-100">
            {rows.map((b) => (
              <label key={b.id} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                <input type="checkbox" name="id" value={b.id} className="h-5 w-5 rounded" />
                <span className="min-w-0 flex-1 truncate text-sm"><span className="font-mono text-xs font-bold text-brand-800">{b.id}</span> {b.name}</span>
                <span className="hidden text-xs text-slate-500 sm:block">{b.location_name}</span>
              </label>
            ))}
          </Card>
          {rows.length === 300 && <p className="mt-2 text-xs text-slate-500">Se muestran las primeras 300. Afina la búsqueda para ver otras.</p>}
        </form>
      )}
    </>
  );
}
