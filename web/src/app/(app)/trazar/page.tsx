import { TrazarClient } from "./trazar-client";
import { PageHeader } from "@/components/ui";
import { requireActive } from "@/lib/session";

export const metadata = { title: "Trazar una caja" };

export default async function TrazarPage() {
  await requireActive();
  return (
    <>
      <PageHeader title="Trazar una caja" subtitle="Consulta dónde está, en qué estado y por dónde pasó. Solo lectura: no modifica nada." />
      <TrazarClient />
    </>
  );
}
