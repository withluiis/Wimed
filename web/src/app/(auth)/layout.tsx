import { CurrentYear } from "@/components/auth-fields";
import { Logo } from "@/components/logo";

/** Marco común de ingreso, registro y confirmación: fondo ambiental, logo con halo y tarjeta de cristal. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="auth-bg" aria-hidden>
        <span className="bubble bubble-a" />
        <span className="bubble bubble-b" />
        <span className="bubble bubble-c" />
        <span className="bubble bubble-d" />
        <span className="bubble bubble-e" />
        <span className="bubble bubble-f" />
      </div>
      <main className="relative z-10 flex min-h-dvh flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="rise mb-7 text-center">
            <div className="relative mx-auto mb-3 h-[92px] w-[92px]">
              <span className="logo-halo" aria-hidden />
              <Logo size={92} className="relative h-[92px] w-[92px] drop-shadow-[0_6px_24px_rgba(34,211,238,.35)]" />
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-brand-700">WiMed</h1>
            <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-slate-600">
              Trazabilidad de cajas e instrumental quirúrgico para tu centro de salud.
            </p>
          </div>
          <div className="glass auth-glass rise p-6 sm:p-8" style={{ animationDelay: ".08s" }}>{children}</div>
          <p className="rise mt-4 text-center text-xs text-slate-500" style={{ animationDelay: ".16s" }}>
            Uso exclusivo del personal autorizado. No ingreses datos de pacientes.
          </p>
        </div>
        <footer className="rise mt-8 text-center text-xs text-slate-500" style={{ animationDelay: ".22s" }}>
          <p>Desarrollado por <strong className="font-semibold text-slate-700">Vexari</strong></p>
          <p className="mt-0.5">© <CurrentYear /> Vexari. Todos los derechos reservados.</p>
        </footer>
      </main>
    </>
  );
}
