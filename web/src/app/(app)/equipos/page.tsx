import { MachinesBoard, type CycleItem } from "./machines-client";
import { PageHeader } from "@/components/ui";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { requireActive } from "@/lib/session";
import type { MachineOverview } from "@/lib/types";

export const metadata = { title: "Equipos" };

export default async function MachinesPage() {
  const { supabase } = await requireActive();
  const [machines, items] = await Promise.all([
    supabase.from("machine_overview").select("*").order("type").order("name"),
    supabase.from("instrument_overview").select("id, name, is_urgent, location_name, in_cycle_id").not("in_cycle_id", "is", null),
  ]);
  return (
    <>
      <PageHeader
        title="Equipos de esterilización"
        subtitle="Autoclaves, lavadoras y esterilizadores: disponibilidad y cajas dentro de cada equipo."
        actions={<RealtimeRefresh tables={["machines", "machine_cycles", "instruments"]} />}
      />
      <MachinesBoard machines={(machines.data ?? []) as MachineOverview[]} items={(items.data ?? []) as CycleItem[]} />
    </>
  );
}
