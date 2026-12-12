import Link from "next/link";
import { AlertIcon } from "./icons";
import { INCIDENT_KIND_LABELS } from "@/lib/labels";
import { Elapsed } from "./elapsed";
import type { MachineOverview } from "@/lib/types";

/** Banner rojo del panel por cada equipo bloqueado por un incidente abierto (máxima prioridad). */
export function IncidentBanners({ machines }: { machines: MachineOverview[] }) {
  const blocked = machines.filter((m) => m.blocked);
  if (blocked.length === 0) return null;
  return (
    <ul className="space-y-2" aria-label="Equipos bloqueados por incidente">
      {blocked.map((m) => {
        const pending = Number(m.incident_held_pending);
        return (
          <li key={m.id}>
            <Link href="/equipos" className="lift flex items-start gap-2.5 rounded-xl bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-500/40">
              <AlertIcon width={20} height={20} className="mt-0.5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block">{m.name} bloqueado · {m.incident_kind ? INCIDENT_KIND_LABELS[m.incident_kind] : "incidente"}</span>
                <span className="block text-xs font-medium text-red-700/90">
                  {pending > 0 ? `${pending} caja${pending === 1 ? "" : "s"} retenida${pending === 1 ? "" : "s"} por evaluar · ` : ""}
                  abierto hace <Elapsed since={m.incident_opened_at} /> · requiere evaluación de esterilización
                </span>
              </span>
              <span aria-hidden className="mt-0.5">→</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
