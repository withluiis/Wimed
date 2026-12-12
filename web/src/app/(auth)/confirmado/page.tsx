"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ButtonLink } from "@/components/ui";

const subscribe = () => () => {};
/** ¿La URL trae un error de Supabase (en la consulta o en el hash)? En el servidor siempre es false. */
function urlHasError(): boolean {
  const params = new URLSearchParams(window.location.search + "&" + window.location.hash.replace(/^#/, ""));
  return Boolean(params.get("error") || params.get("error_code"));
}

/**
 * Destino del enlace del correo de confirmación. Supabase ya confirmó el correo antes de redirigir aquí;
 * si el enlace venció o ya se usó, informa el error en la URL.
 */
export default function ConfirmedPage() {
  const failed = useSyncExternalStore(subscribe, urlHasError, () => false);

  if (failed) {
    return (
      <div className="space-y-4 text-center">
        <h2 className="text-xl font-bold text-slate-900">El enlace ya no es válido</h2>
        <p className="text-sm text-slate-600">
          El enlace venció o ya se usó. Si ya confirmaste tu correo antes, ingresa con tu correo y contraseña.
          Si no, vuelve a solicitar acceso o avisa al administrador.
        </p>
        <div className="flex flex-col gap-2">
          <ButtonLink href="/login" size="lg" className="btn-aqua w-full">Ir a iniciar sesión</ButtonLink>
          <Link href="/registro" className="text-sm font-semibold text-brand-700 hover:underline">Solicitar acceso de nuevo</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-center">
      <h2 className="text-xl font-bold tracking-tight text-slate-900">¡Correo confirmado!</h2>
      <p className="text-sm text-slate-600">
        Tu solicitud quedó registrada. Un administrador revisará que perteneces al personal autorizado y activará tu cuenta.
        Cuando lo haga podrás ingresar con tu correo y contraseña.
      </p>
      <ButtonLink href="/login" size="lg" className="btn-aqua w-full">Ir a iniciar sesión</ButtonLink>
    </div>
  );
}
