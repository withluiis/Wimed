import Link from "next/link";
import type { ReactNode } from "react";
import { StatusBadge, UrgentBadge, Badge, HeldBadge } from "./ui";
import { daysUntil, formatDate } from "@/lib/utils";
import type { InstrumentOverview } from "@/lib/types";

export function ExpiryText({ box }: { box: Pick<InstrumentOverview, "status" | "expires_at"> }) {
  if (box.status !== "sterile" || !box.expires_at) return null;
  const d = daysUntil(box.expires_at);
  if (d === null) return null;
  if (d < 0) return <span className="text-xs font-semibold text-amber-700">Venció el {formatDate(box.expires_at)}</span>;
  return <span className={`text-xs ${d <= 7 ? "font-semibold text-amber-700" : "text-slate-500"}`}>Vence el {formatDate(box.expires_at)} ({d} d)</span>;
}

export function BoxSummary({ box, href, actions }: { box: InstrumentOverview; href?: string; actions?: ReactNode }) {
  const title = (
    <>
      <span className="font-mono text-sm font-bold text-brand-800">{box.id}</span>
      <span className="ml-2 font-semibold text-slate-900">{box.name}</span>
    </>
  );
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-1.5">
        <div className="text-base leading-snug">{href ? <Link href={href} className="hover:underline">{title}</Link> : title}</div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={box.effective_status} />
          {box.is_urgent && <UrgentBadge />}
          {box.held_incident_id && <HeldBadge />}
          {box.ownership === "external" && <Badge tone="indigo">Externa · {box.provider_name}</Badge>}
          {!box.is_operational && <Badge tone="red">No operativa</Badge>}
          {box.in_machine_name && <Badge tone="violet">En {box.in_machine_name}</Badge>}
        </div>
        <p className="text-sm text-slate-600">
          <span className="font-medium text-slate-800">{box.location_name ?? "Sin ubicación"}</span>
          {box.specialty && <> · {box.specialty}</>}
        </p>
        <ExpiryText box={box} />
      </div>
      {actions}
    </div>
  );
}
