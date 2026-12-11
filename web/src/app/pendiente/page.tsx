import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { SignOutButton } from "@/components/app-shell";
import { RefreshButton } from "@/components/refresh-button";
import { getSession } from "@/lib/session";

export const metadata = { title: "Cuenta pendiente" };

export default async function PendingPage() {
  const { user, profile } = await getSession();
  if (!user) redirect("/login");
  if (profile?.status === "active") redirect("/");

  const disabled = profile?.status === "disabled";
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-md ring-1 ring-slate-200">
        <Logo size={64} className="mx-auto mb-1 h-16 w-16" />
        <h1 className="text-2xl font-extrabold text-brand-700">Wimed</h1>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          {disabled ? "Tu cuenta está deshabilitada" : "Tu cuenta está pendiente de aprobación"}
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          {disabled
            ? "Contacta al administrador de tu centro para volver a tener acceso."
            : "Un administrador debe aprobar tu acceso y asignarte un perfil. Cuando lo haga, pulsa «Revisar de nuevo»."}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          {!disabled && <RefreshButton />}
          <SignOutButton className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50" />
        </div>
      </div>
    </main>
  );
}
