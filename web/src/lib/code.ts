/** El QR contiene solo el código de la caja (ej. WIM-C001). Aceptamos también una URL que lo termine. */
export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_.-]{1,39}$/;

export function parseScannedCode(raw: string): string {
  let v = raw.trim();
  if (/^https?:\/\//i.test(v)) {
    try {
      const u = new URL(v);
      v = u.searchParams.get("id") ?? u.pathname.split("/").filter(Boolean).pop() ?? v;
    } catch {
      /* se usa tal cual */
    }
  }
  return v.replace(/^WIMED[:|]/i, "").trim().toUpperCase().slice(0, 40);
}
