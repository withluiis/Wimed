import Link from "next/link";
import { notFound } from "next/navigation";
import { ProviderBoxes } from "./provider-boxes";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { isStaff } from "@/lib/flow";
import { requireActive } from "@/lib/session";
import type { InstrumentOverview, Provider } from "@/lib/types";
import { first, formatDate, formatDateTime } from "@/lib/utils";
import { PrinterIcon } from "@/components/icons";

export const metadata = { title: "Proveedor" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProviderPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const batchParam = first((await searchParams).batch);
  if (!UUID.test(id)) notFound();
  const { supabase, profile } = await requireActive();

  const [provRes, batchRes, boxRes] = await Promise.all([
    supabase.from("providers").select("id, name, code, tax_id, contact_name, phone, email, notes, is_active").eq("id", id).maybeSingle(),
    supabase.from("loan_batches").select("id, reference, received_at, received_by_name, expected_return_on, notes").eq("provider_id", id).order("received_at", { ascending: false }),
    (() => {
      let q = supabase.from("instrument_overview").select("*").eq("provider_id", id).order("id");
      if (batchParam && UUID.test(batchParam)) q = q.eq("loan_batch_id", batchParam);
      return q;
    })(),
  ]);
  const provider = provRes.data as Provider | null;
  if (!provider) notFound();
  const batches = (batchRes.data ?? []) as Array<{ id: string; reference: string | null; received_at: string; received_by_name: string; expected_return_on: string | null; notes: string | null }>;
  const boxes = (boxRes.data ?? []) as InstrumentOverview[];
  const batchCount = (bid: string) => boxes.filter((b) => b.loan_batch_id === bid).length;

  return (
    <>
      <div className="mb-4"><Link href="/proveedores" className="text-sm font-semibold text-brand-700 hover:underline">← Proveedores</Link></div>
      <PageHeader
        title={provider.name}
        subtitle={[provider.tax_id && `RUT ${provider.tax_id}`, provider.contact_name, provider.phone, provider.email].filter(Boolean).join(" · ") || `Código ${provider.code}`}
        actions={<>
          <RealtimeRefresh tables={["instruments"]} />
          {isStaff(profile.role) && <ButtonLink href="/proveedores/ingreso">Registrar ingreso</ButtonLink>}
          <ButtonLink variant="secondary" href={`/etiquetas/hoja?provider=${provider.id}${batchParam ? `&batch=${batchParam}` : ""}`}><PrinterIcon /> Etiquetas</ButtonLink>
        </>}
      />

      {batches.length > 0 && (
        <Card className="mb-5 divide-y divide-slate-100">
          {batches.map((b) => (
            <Link key={b.id} href={`/proveedores/${provider.id}?batch=${b.id}`} className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 ${batchParam === b.id ? "bg-brand-50" : ""}`}>
              <span className="font-semibold">{b.reference ?? "Ingreso sin referencia"} <span className="font-normal text-slate-500">· {batchCount(b.id)} caja(s)</span></span>
              <span className="text-xs text-slate-500">{formatDateTime(b.received_at)} · {b.received_by_name}{b.expected_return_on && <> · devolver antes del {formatDate(b.expected_return_on)}</>}</span>
            </Link>
          ))}
          {batchParam && <Link href={`/proveedores/${provider.id}`} className="block px-4 py-2 text-sm font-semibold text-brand-700 hover:underline">Ver todas las cajas del proveedor</Link>}
        </Card>
      )}

      <ProviderBoxes boxes={boxes} canReturn={isStaff(profile.role)} />
    </>
  );
}
