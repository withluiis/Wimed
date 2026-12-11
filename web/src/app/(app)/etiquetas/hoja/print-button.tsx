"use client";
import { PrinterIcon } from "@/components/icons";
import { Button } from "@/components/ui";

export function PrintButton() {
  return <Button onClick={() => window.print()}><PrinterIcon /> Imprimir</Button>;
}
