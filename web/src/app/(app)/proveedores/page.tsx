import Link from "next/link";
import { NewProviderButton } from "./new-provider-button";
import { ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { PlusIcon } from "@/components/icons";
import { isStaff } from "@/lib/flow";
import { requireActive } from "@/lib/session";
import type { Provider } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata = { title: "Proveedores" };

interface BatchRow { id: string; reference: string | null; received_at: string; received_by_name: string; expected_return_on: string | null; provider_id: string; providers: { name: string } | null }

export default async function ProvidersPage() {
  const { supabase, profile } = await requireActive();
  const [prov, ext, batches] = await Promise.all([
    supabase.from("providers").select("id, name, code, tax_id, contact_name, phone, email, notes, is_active").order("name"),
    supabase.from("instrument_overview").select("provider_id, status, is_urgent").eq("ownership", "external"),
    supabase.from("loan_batches").select("id, reference, received_at, received_by_name, expected_return_on, provider_id, providers(name)").order("received_at", { ascending: false }).limit(8),
  ]);
  const providers = (prov.data ?? []) as Provider[];
  const boxes = (ext.data ?? []) as Array<{ provider_id: string; status: string; is_urgent: boolean }>;
  const recent = (batches.data ?? []) as unknown as BatchRow[];
  const staff = isStaff(profile.role);

  return (
    <>
      <PageHeader
        title="Proveedores externos"
        subtitle="Cajas en tránsito que llegan desde empresas externas, con su trazabilidad completa."
        actions={staff && (<><NewProviderButton /><ButtonLink href="/proveedores/ingreso"><PlusIcon /> Registrar ingreso de cajas</ButtonLink></>)}
      />

      {providers.length === 0 ? (
        <EmptyState title="Aún no hay proveedores">{staff ? "Crea el primero con «Nuevo proveedor»." : "El personal de esterilización puede registrarlos."}</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {providers.map((p) => {
            const mine = boxes.filter((b) => b.provider_id === p.id);
            const inHouse = mine.filter((b) => b.status !== "returned").length;
            const urgent = mine.filter((b) => b.is_urgent).length;
            return (
              <Link key={p.id} href={`/proveedores/${p.id}`}>
                <Card className="h-full p-4 transition hover:shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-bold text-slate-900">{p.name}</h2>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-600">{p.code}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div><p className="text-2xl font-extrabold tabular-nums text-slate-900">{mine.length}</p><p className="text-[11px] text-slate-500">cajas totales</p></div>
                    <div><p className="text-2xl font-extrabold tabular-nums text-brand-700">{inHouse}</p><p className="text-[11px] text-slate-500">en el centro</p></div>
                    <div><p className={`text-2xl font-extrabold tabular-nums ${urgent ? "text-red-600" : "text-slate-300"}`}>{urgent}</p><p className="text-[11px] text-slate-500">urgentes</p></div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      {recent.length > 0 && (
        <>
          <h2 className="mb-2 mt-8 text-sm font-bold uppercase tracking-wide text-slate-500">Últimos ingresos</h2>
          <Card className="divide-y divide-slate-100">
            {recent.map((b) => (
              <Link key={b.id} href={`/proveedores/${b.provider_id}?batch=${b.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-slate-50">
                <span><strong>{b.providers?.name}</strong>{b.reference && <span className="text-slate-600"> · {b.reference}</span>}</span>
                <span className="text-xs text-slate-500">
                  {formatDateTime(b.received_at)} · recibió {b.received_by_name}{b.expected_return_on && <> · devolución prevista {formatDate(b.expected_return_on)}</>}
                </span>
              </Link>
            ))}
          </Card>
        </>
      )}
    </>
  );
}
