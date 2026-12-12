import { AppProvider } from "@/components/app-context";
import { AppShell } from "@/components/app-shell";
import { CycleWatcher } from "@/components/cycle-watcher";
import { getLocations, requireActive } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile } = await requireActive();
  const [locations, { data: center }] = await Promise.all([
    getLocations(supabase),
    supabase.from("centers").select("name").eq("id", profile.center_id).maybeSingle(),
  ]);
  const centerName = (center as { name: string } | null)?.name ?? profile.center_id;

  return (
    <AppProvider value={{ profile, locations, centerName }}>
      <CycleWatcher />
      <AppShell profile={profile} centerName={centerName}>{children}</AppShell>
    </AppProvider>
  );
}
