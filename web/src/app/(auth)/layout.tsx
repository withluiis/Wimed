import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-brand-50 to-slate-100 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <Logo size={88} className="mx-auto mb-2 h-[88px] w-[88px]" />
          <h1 className="text-4xl font-extrabold tracking-tight text-brand-700">Wimed</h1>
          <p className="mt-1 text-sm text-slate-600">Trazabilidad de cajas e instrumental quirúrgico</p>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-md ring-1 ring-slate-200 sm:p-8">{children}</div>
        <p className="mt-4 text-center text-xs text-slate-500">Uso exclusivo del personal autorizado. No ingreses datos de pacientes.</p>
      </div>
    </main>
  );
}
