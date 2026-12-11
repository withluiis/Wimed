"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui";
import { CameraIcon } from "./icons";

/**
 * Lector de QR con la cámara del teléfono o notebook (jsQR). Requiere HTTPS (o localhost).
 * Evita lecturas repetidas del mismo código durante 2,5 s.
 */
export function QrScanner({ onCode, label = "Escanear con la cámara" }: { onCode: (code: string) => void; label?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  });

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    const last = { code: "", at: 0 };
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    (async () => {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          throw Object.assign(new Error("insecure"), { name: "InsecureContext" });
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        const video = videoRef.current;
        if (!video || !ctx) return;
        video.srcObject = stream;
        await video.play();
        const { default: jsQR } = await import("jsqr");
        let lastRun = 0;
        const tick = (t: number) => {
          if (stopped) return;
          raf = requestAnimationFrame(tick);
          if (t - lastRun < 120 || video.readyState < 2 || !video.videoWidth) return;
          lastRun = t;
          const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const res = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
          if (!res?.data) return;
          const now = Date.now();
          const repeated = res.data === last.code && now - last.at < 2500;
          last.code = res.data;
          last.at = now;
          if (!repeated) {
            navigator.vibrate?.(60);
            onCodeRef.current(res.data);
          }
        };
        raf = requestAnimationFrame(tick);
      } catch (e) {
        const name = (e as { name?: string }).name;
        setError(
          name === "NotAllowedError" ? "Permiso de cámara denegado. Habilítalo en el navegador para escanear."
          : name === "NotFoundError" ? "No se encontró una cámara en este dispositivo."
          : name === "InsecureContext" ? "La cámara solo funciona en una conexión segura (HTTPS)."
          : "No se pudo abrir la cámara. Puedes escribir el código o usar la pistola lectora.",
        );
        setActive(false);
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active]);

  return (
    <div className="space-y-2">
      {!active ? (
        <Button size="lg" className="w-full" onClick={() => { setError(null); setActive(true); }}>
          <CameraIcon /> {label}
        </Button>
      ) : (
        <div className="space-y-2">
          <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-2xl bg-black">
            <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-2/3 w-2/3 rounded-2xl border-4 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,.35)]" />
            </div>
            <p className="absolute inset-x-0 bottom-2 text-center text-xs font-medium text-white/90">Apunta al QR de la hoja de la caja</p>
          </div>
          <Button variant="secondary" className="w-full" onClick={() => setActive(false)}>Cerrar cámara</Button>
        </div>
      )}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">{error}</p>}
    </div>
  );
}
