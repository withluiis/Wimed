"use client";
import { useRouter } from "next/navigation";
import { Button } from "./ui";

export function RefreshButton({ label = "Revisar de nuevo" }: { label?: string }) {
  const router = useRouter();
  return <Button onClick={() => router.refresh()}>{label}</Button>;
}
