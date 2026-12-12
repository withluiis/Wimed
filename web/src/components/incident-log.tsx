import { Badge, Card } from "./ui";
import { INCIDENT_KIND_LABELS, INCIDENT_OUTCOME_LABELS } from "@/lib/labels";
import { formatDateTime } from "@/lib/utils";
import type { IncidentRow } from "@/lib/types";

/** Registro de incidentes recientes: quién los abrió, qué se hizo con las cajas y cómo se evaluó el equipo. */
export function IncidentLog({ incidents }: { incidents: IncidentRow[] }) {
  if (incidents.length === 0) return null;
  return (
    <section aria-labelledby="inc-h" className="mt-8">
      <h2 id="inc-h" className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">Incidentes recientes</h2>
      <Card className="divide-y divide-slate-100">
        {incidents.map((i) => (
          <article key={i.id} className="space-y-1 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-900">
                {i.machines?.name ?? "Equipo"} <span className="font-medium text-slate-600">· {INCIDENT_KIND_LABELS[i.kind]}</span>
              </p>
              {i.status === "open"
                ? <Badge tone="red">Abierto</Badge>
                : <Badge tone={i.outcome ? INCIDENT_OUTCOME_LABELS[i.outcome].tone : "slate"}>Evaluado · {i.outcome ? INCIDENT_OUTCOME_LABELS[i.outcome].label : "cerrado"}</Badge>}
            </div>
            <p className="text-sm text-slate-700">«{i.description}»</p>
            <p className="text-xs text-slate-500">
              Abierto {formatDateTime(i.opened_at)} por {i.opened_by_name}
              {i.held_count > 0 ? ` · ${i.held_count} caja${i.held_count === 1 ? "" : "s"} retenida${i.held_count === 1 ? "" : "s"}` : ""}
            </p>
            {i.status === "resolved" && (
              <p className="text-xs text-slate-600">
                Evaluado {formatDateTime(i.resolved_at)}{i.resolved_by_name ? ` por ${i.resolved_by_name}` : ""}
                {i.resolution_notes ? <> · «{i.resolution_notes}»</> : null}
              </p>
            )}
          </article>
        ))}
      </Card>
    </section>
  );
}
