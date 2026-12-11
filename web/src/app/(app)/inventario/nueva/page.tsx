import { redirect } from "next/navigation";
import { NewBoxForm } from "./new-box-form";
import { PageHeader } from "@/components/ui";
import { isStaff } from "@/lib/flow";
import { requireActive } from "@/lib/session";

export const metadata = { title: "Nueva caja" };

export default async function NewBoxPage() {
  const { supabase, profile } = await requireActive();
  if (!isStaff(profile.role)) redirect("/inventario");
  const { data } = await supabase.from("instruments").select("specialty").not("specialty", "is", null).limit(1000);
  const specialties = [...new Set(((data ?? []) as Array<{ specialty: string }>).map((s) => s.specialty))].sort((a, b) => a.localeCompare(b, "es"));
  return (
    <>
      <PageHeader title="Nueva caja propia" subtitle="Al guardar se genera el QR para imprimir y pegar en la hoja de la caja." />
      <NewBoxForm specialties={specialties} />
    </>
  );
}
