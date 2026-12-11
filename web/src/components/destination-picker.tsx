"use client";
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { roleCanMoveTo } from "@/lib/flow";
import { KIND_META } from "@/lib/labels";
import type { AppLocation, LocationKind, Role } from "@/lib/types";

const GROUPS: Array<{ title: string; kinds: LocationKind[] }> = [
  { title: "Esterilización", kinds: ["dirty", "washing", "assembly", "processing", "sterile_central"] },
  { title: "Pabellón", kinds: ["sterile_or", "or_room"] },
  { title: "Otros", kinds: ["out_of_service"] },
];

const TONE_BTN: Record<string, string> = {
  orange: "border-orange-300 bg-orange-50 text-orange-900 hover:bg-orange-100",
  blue: "border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100",
  indigo: "border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100",
  violet: "border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100",
  green: "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100",
  teal: "border-brand-300 bg-brand-50 text-brand-900 hover:bg-brand-100",
  slate: "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100",
};

/** Botones grandes (táctiles) para elegir el lugar de destino. */
export function DestinationPicker({ locations, role, currentId, selectedId, onPick, exclude }: {
  locations: AppLocation[];
  role: Role;
  currentId?: string | null;
  selectedId?: string | null;
  onPick: (loc: AppLocation) => void;
  exclude?: LocationKind[];
}) {
  const groups = useMemo(
    () => GROUPS.map((g) => ({
      ...g,
      items: locations.filter((l) => g.kinds.includes(l.kind) && !exclude?.includes(l.kind)).sort((a, b) => a.sort_order - b.sort_order),
    })).filter((g) => g.items.length),
    [locations, exclude],
  );

  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.title}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {g.items.map((l) => {
              const here = l.id === currentId;
              const allowed = roleCanMoveTo(role, l.kind);
              const selected = l.id === selectedId;
              const tone = KIND_META[l.kind].tone;
              return (
                <button
                  key={l.id}
                  type="button"
                  disabled={here || !allowed}
                  onClick={() => onPick(l)}
                  title={!allowed ? "Tu perfil no puede dejar cajas aquí" : here ? "La caja ya está aquí" : undefined}
                  className={cn(
                    "min-h-14 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold leading-tight transition",
                    TONE_BTN[tone],
                    selected && "ring-4 ring-brand-500/50",
                    (here || !allowed) && "cursor-not-allowed opacity-40",
                  )}
                >
                  {l.name}
                  {here && <span className="mt-0.5 block text-xs font-normal">Ubicación actual</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
