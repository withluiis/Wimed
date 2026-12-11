"use client";
import { useEffect, useState } from "react";
import { elapsedText } from "@/lib/utils";

/** "hace 12 min" calculado en el navegador (evita diferencias servidor/cliente). */
export function Elapsed({ since }: { since: string | null }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, []);
  if (!since || now === null) return <span>…</span>;
  return <span>{elapsedText(since, now)}</span>;
}
