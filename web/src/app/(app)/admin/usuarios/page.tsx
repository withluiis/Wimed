import { UsersTable, type AdminUser } from "./users-table";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Usuarios" };

export default async function UsersPage() {
  const { supabase, user } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_list_users");
  return (
    <>
      <PageHeader title="Usuarios" subtitle="Aprueba cuentas nuevas y asigna el cargo. Nadie puede operar hasta que lo apruebes." />
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">No se pudo cargar la lista de usuarios.</p>}
      <UsersTable users={(data ?? []) as AdminUser[]} meId={user.id} />
    </>
  );
}
