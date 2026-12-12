"use client";
import { useSyncExternalStore } from "react";

// Un solo reloj compartido (1 s) para todos los contadores de la pantalla.
const listeners = new Set<() => void>();
let current = 0;
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) {
    current = Date.now();
    timer = setInterval(() => {
      current = Date.now();
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
      current = 0;
    }
  };
}

/** Hora actual en ms, actualizada cada segundo. `null` hasta que el navegador se hidrata (evita desfases servidor/cliente). */
export function useNow(): number | null {
  const v = useSyncExternalStore(subscribe, () => current, () => 0);
  return v || null;
}
