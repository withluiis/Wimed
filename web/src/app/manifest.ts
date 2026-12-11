import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Wimed · Trazabilidad de instrumental",
    short_name: "Wimed",
    description: "Trazabilidad de cajas e instrumental quirúrgico.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#188b82",
    lang: "es-CL",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
