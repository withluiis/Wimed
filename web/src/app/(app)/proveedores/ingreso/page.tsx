import { redirect } from "next/navigation";
import { IntakeForm } from "./intake-form";
import { PageHeader } from "@/components/ui";
import { isStaff } from "@/lib/flow";
import { requireActive } from "@/lib/session";
import type { Provider } from "@/lib/types";

export const metadata = { title: "Ingreso de cajas externas" };

export default async function IntakePage() {
  const { supabase, profile } = await requireActive();
  if (!isStaff(profile.role)) redirect("/proveedores");
  const { data } = await supabase.from("providers").select("id, name, code, tax_id, contact_name, phone, email, notes, is_active").eq("is_active", true).order("name");
  return (
    <>
      <PageHeader title="Ingreso de cajas externas" subtitle="Registra las cajas que trae una empresa. Cada una recibe su código QR y entra por el área sucia." />
      <IntakeForm initialProviders={(data ?? []) as Provider[]} />
    </>
  );
}
