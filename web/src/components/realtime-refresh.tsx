"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Se suscribe a cambios (Supabase Realtime) y refresca los datos de la página. */
export function RealtimeRefresh({ tables }: { tables: string[] }) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  const key = tables.join(",");

  useEffect(() => {
    const supabase = getSupabase();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 500);
    };
    let channel = supabase.channel(`wimed-${key}`);
    for (const table of key.split(",")) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    }
    channel.subscribe((status: string) => setLive(status === "SUBSCRIBED"));
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [key, router]);

  return (
    <span className="no-print inline-flex items-center gap-1.5 text-xs text-slate-500" title={live ? "Actualización automática activa" : "Conectando…"}>
      <span className={cn("h-2 w-2 rounded-full", live ? "bg-emerald-500" : "bg-slate-300")} />
      {live ? "En vivo" : "Conectando…"}
    </span>
  );
}
