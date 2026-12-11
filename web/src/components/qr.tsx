import QRCode from "qrcode";

/** QR como SVG, generado en el servidor. El contenido es solo el código de la caja. */
export async function QrSvg({ value, className }: { value: string; className?: string }) {
  const svg = await QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return (
    <div
      role="img"
      aria-label={`Código QR ${value}`}
      className={`[&>svg]:h-full [&>svg]:w-full ${className ?? ""}`}
      // SVG generado por la librería a partir de un texto validado; no contiene entrada HTML del usuario.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
