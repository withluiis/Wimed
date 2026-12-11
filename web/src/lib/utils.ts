export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const TZ = "America/Santiago";
const dateTime = new Intl.DateTimeFormat("es-CL", { dateStyle: "short", timeStyle: "short", timeZone: TZ });
const dateOnly = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeZone: TZ });

export const formatDateTime = (iso?: string | null) => (iso ? dateTime.format(new Date(iso)) : "—");
export const formatDate = (iso?: string | null) => (iso ? dateOnly.format(new Date(iso)) : "—");

/** Días enteros hasta una fecha (negativo = ya pasó). */
export function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  return Math.floor((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

/** Texto corto "hace 5 min" / "hace 2 h 10 min". */
export function elapsedText(iso?: string | null, now = Date.now()): string {
  if (!iso) return "—";
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "recién";
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 48) return `${h} h ${mins % 60} min`;
  return `${Math.floor(h / 24)} d`;
}

/** Limpia el texto de búsqueda para usarlo dentro de filtros PostgREST (.or / ilike). */
export function sanitizeSearch(q: string | undefined | null): string {
  return (q ?? "").replace(/[%,()*\\:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

export function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
