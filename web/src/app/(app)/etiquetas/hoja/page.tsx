import Link from "next/link";
import { PrintButton } from "./print-button";
import { QrSvg } from "@/components/qr";
import { EmptyState, PageHeader } from "@/components/ui";
import { instrumentQuery } from "@/lib/queries";
import { requireActive } from "@/lib/session";
import type { InstrumentOverview } from "@/lib/types";
import { first } from "@/lib/utils";

export const metadata = { title: "Hoja de etiquetas" };
type SP = Promise<Record<string, string | string[] | undefined>>;

const MAX_LABELS = 300;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{1,39}$/;

export default async function LabelSheetPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { supabase } = await requireActive();

  const rawIds = ([] as string[]).concat(sp.id ?? []).map((s) => s.trim().toUpperCase()).filter((s) => ID_RE.test(s));
  const ids = [...new Set(rawIds)].slice(0, MAX_LABELS);
  const small = first(sp.size) === "small";

  const res = await instrumentQuery(supabase, {
    q: first(sp.q), loc: first(sp.loc), own: first(sp.own), provider: first(sp.provider), batch: first(sp.batch), ids,
  }).order("id").limit(MAX_LABELS);
  const rows = (res.data ?? []) as InstrumentOverview[];

  return (
    <>
      <div className="no-print">
        <div className="mb-3"><Link href="/etiquetas" className="text-sm font-semibold text-brand-700 hover:underline">← Elegir otras cajas</Link></div>
        <PageHeader
          title="Hoja de etiquetas"
          subtitle={`${rows.length} etiqueta${rows.length === 1 ? "" : "s"}. En el diálogo de impresión usa tamaño real (sin escalar) y márgenes mínimos.`}
          actions={<PrintButton />}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No hay cajas para imprimir" />
      ) : (
        <div className={small ? "labels-small" : "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3 print:gap-2"}>
          {rows.map((b) => (
            <div key={b.id} className={small ? "label-small light-scope" : "light-scope break-inside-avoid rounded-lg border border-slate-300 bg-white p-3 text-center"}>
              <QrSvg value={b.id} className={small ? "label-qr" : "mx-auto h-32 w-32"} />
              <p className="mt-1 font-mono text-sm font-bold leading-tight text-slate-900">{b.id}</p>
              <p className={`${small ? "text-[7pt]" : "text-xs"} line-clamp-2 leading-tight text-slate-700`}>{b.name}</p>
              {b.ownership === "external" && b.provider_name && <p className={`${small ? "text-[6pt]" : "text-[10px]"} text-slate-500`}>Ext.: {b.provider_name}</p>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
