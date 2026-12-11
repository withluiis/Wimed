import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Wimed · Trazabilidad de instrumental", template: "%s · Wimed" },
  description: "Trazabilidad de cajas e instrumental quirúrgico: pabellones, esterilización y proveedores externos.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#188b82", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL">
      <body className="antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
