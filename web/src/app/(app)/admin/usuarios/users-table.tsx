"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { Badge, Button, Card, EmptyState, inputClass } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { ROLE_LABELS, ROLE_OPTIONS } from "@/lib/labels";
import { getSupabase } from "@/lib/supabase/client";
import type { ProfileStatus, Role } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export interface AdminUser {
  id: string; email: string; full_name: string; role: Role; requested_role: Role | null; status: ProfileStatus; created_at: string;
}

const STATUS_TONE = { pending: "amber", active: "green", disabled: "slate" } as const;
const STATUS_LABEL = { pending: "Pendiente", active: "Activo", disabled: "Desactivado" } as const;

export function UsersTable({ users, meId }: { users: AdminUser[]; meId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [roles, setRoles] = useState<Record<string, Role>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function apply(u: AdminUser, status: ProfileStatus) {
    const role = roles[u.id] ?? u.role;
    setBusy(u.id);
    const { error } = await getSupabase().rpc("approve_user", { p_user: u.id, p_role: role, p_status: status });
    setBusy(null);
    if (error) return toast.error(friendlyError(error));
    toast.success(`${u.full_name}: ${STATUS_LABEL[status].toLowerCase()} · ${ROLE_LABELS[role]}`);
    router.refresh();
  }

  if (users.length === 0) return <EmptyState title="No hay usuarios" />;

  return (
    <Card className="divide-y divide-slate-100">
      {users.map((u) => {
        const isMe = u.id === meId;
        const current = roles[u.id] ?? u.role;
        return (
          <div key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <p className="truncate font-semibold text-slate-900">{u.full_name}{isMe && <span className="ml-1 text-xs font-normal text-slate-500">(tú)</span>}</p>
              <p className="truncate text-xs text-slate-500">{u.email} · registro {formatDateTime(u.created_at)}</p>
              {u.status === "pending" && u.requested_role && <p className="text-xs text-amber-800">Pidió el cargo: {ROLE_LABELS[u.requested_role]} (solo referencia)</p>}
            </div>
            <Badge tone={STATUS_TONE[u.status]}>{STATUS_LABEL[u.status]}</Badge>
            <select aria-label={`Cargo de ${u.full_name}`} value={current} disabled={isMe} onChange={(e) => setRoles((r) => ({ ...r, [u.id]: e.target.value as Role }))} className={`${inputClass} w-auto py-1.5`}>
              {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
            {!isMe && (
              <div className="flex gap-2">
                {u.status !== "active" && <Button size="sm" loading={busy === u.id} onClick={() => apply(u, "active")}>{u.status === "pending" ? "Aprobar" : "Reactivar"}</Button>}
                {u.status === "active" && current !== u.role && <Button size="sm" loading={busy === u.id} onClick={() => apply(u, "active")}>Guardar cargo</Button>}
                {u.status !== "disabled" && <Button size="sm" variant="danger" loading={busy === u.id} onClick={() => apply(u, "disabled")}>Desactivar</Button>}
              </div>
            )}
          </div>
        );
      })}
    </Card>
  );
}
