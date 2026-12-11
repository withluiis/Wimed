import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppLocation, Profile } from "@/lib/types";

/** Sesión + perfil del request actual (una sola consulta por request). */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser(); // valida el token contra Supabase Auth
  if (!user) return { supabase, user: null, profile: null as Profile | null };
  const { data } = await supabase
    .from("profiles")
    .select("id, center_id, full_name, role, status, created_at")
    .eq("id", user.id)
    .maybeSingle();
  return { supabase, user, profile: (data as Profile | null) ?? null };
});

/** Para páginas dentro de (app): exige usuario con cuenta activa. */
export async function requireActive() {
  const s = await getSession();
  if (!s.user) redirect("/login");
  if (!s.profile || s.profile.status !== "active") redirect("/pendiente");
  return { supabase: s.supabase, user: s.user, profile: s.profile };
}

export async function requireAdmin() {
  const s = await requireActive();
  if (s.profile.role !== "admin") redirect("/");
  return s;
}

export async function getLocations(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase
    .from("locations")
    .select("id, code, name, kind, sort_order")
    .eq("is_active", true)
    .order("sort_order");
  return (data ?? []) as AppLocation[];
}
