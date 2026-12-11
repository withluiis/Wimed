import Image from "next/image";

/** Logo oficial de WiMed (public/logo.png, fondo transparente). */
export function Logo({ size = 40, className }: { size?: number; className?: string }) {
  return <Image src="/logo.png" alt="WiMed" width={size} height={size} priority className={className} />;
}
