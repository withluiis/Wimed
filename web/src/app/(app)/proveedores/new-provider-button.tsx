"use client";
import { useState } from "react";
import { NewProviderDialog } from "@/components/new-provider-dialog";
import { Button } from "@/components/ui";
import { PlusIcon } from "@/components/icons";

export function NewProviderButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}><PlusIcon /> Nuevo proveedor</Button>
      <NewProviderDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
