import { PageHeader } from "@/components/ui";
import { ScanClient } from "./scan-client";

export const metadata = { title: "Escanear" };

export default function ScanPage() {
  return (
    <>
      <PageHeader
        title="Escanear y mover cajas"
        subtitle="Con la cámara del teléfono, con la pistola lectora o escribiendo el código."
      />
      <ScanClient />
    </>
  );
}
