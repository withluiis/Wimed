import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/toast";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "WiMed · Trazabilidad de instrumental", template: "%s · WiMed" },
  description: "Trazabilidad de cajas e instrumental quirúrgico: pabellones, esterilización y proveedores externos.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0a1020", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL">
      <body className="antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
