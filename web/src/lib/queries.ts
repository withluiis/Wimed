import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitizeSearch } from "./utils";

export interface InstrumentFilters {
  q?: string;
  loc?: string;
  status?: string;
  own?: string;
  provider?: string;
  batch?: string;
  spec?: string;
  urgent?: string;
  held?: string;
  ids?: string[];
}

export const PAGE_SIZE = 50;

/** Consulta de inventario con los filtros comunes (inventario y etiquetas). */
export function instrumentQuery(
  supabase: SupabaseClient,
  f: InstrumentFilters,
  opts?: { count?: "exact" },
) {
  let q = supabase.from("instrument_overview").select("*", opts);
  const s = sanitizeSearch(f.q);
  if (s) q = q.or(`id.ilike.%${s}%,name.ilike.%${s}%`);
  if (f.loc) q = q.eq("location_code", f.loc);
  if (f.status) q = q.eq("effective_status", f.status);
  if (f.own === "own" || f.own === "external") q = q.eq("ownership", f.own);
  if (f.provider) q = q.eq("provider_id", f.provider);
  if (f.batch) q = q.eq("loan_batch_id", f.batch);
  if (f.spec) q = q.eq("specialty", f.spec);
  if (f.urgent === "1") q = q.eq("is_urgent", true);
  if (f.held === "1") q = q.not("held_incident_id", "is", null);
  if (f.ids?.length) q = q.in("id", f.ids);
  return q;
}

/** Offset (minutos) de America/Santiago en un instante dado. */
function santiagoOffsetMinutes(at: Date): number {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: "America/Santiago", timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value; // "GMT-03:00"
  const m = part?.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!m) return -180;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

/** "2026-12-11" → ISO UTC del inicio (o fin) de ese día en hora de Chile. */
export function santiagoDayBoundary(dateStr: string, end = false): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const guess = new Date(`${dateStr}T${end ? "23:59:59" : "00:00:00"}Z`);
  if (Number.isNaN(guess.getTime())) return null;
  return new Date(guess.getTime() - santiagoOffsetMinutes(guess) * 60_000).toISOString();
}
