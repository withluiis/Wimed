"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { AppLocation, Profile } from "@/lib/types";

interface AppCtx { profile: Profile; locations: AppLocation[]; centerName: string }
const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ value, children }: { value: AppCtx; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp fuera de AppProvider");
  return v;
}
