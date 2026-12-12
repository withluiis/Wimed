"use client";
import { useState, type ComponentType, type InputHTMLAttributes, type ReactNode, type SVGProps } from "react";
import { EyeIcon, EyeOffIcon, LockIcon } from "./icons";
import { cn } from "@/lib/utils";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

/** Clase base de los controles dentro de la tarjeta de cristal (deja espacio para el ícono a la izquierda). */
export const authInputClass =
  "block w-full rounded-xl border-0 bg-card py-3 pl-11 pr-3 text-slate-900 shadow-sm ring-1 ring-slate-300 placeholder:text-slate-400 " +
  "focus:ring-2 focus:ring-brand-400 transition";

/** Campo con etiqueta e ícono. Los hijos son el <input>/<select> con `authInputClass`. */
export function IconField({ label, icon: Icon, hint, children, trailing }: {
  label: string; icon: Icon; hint?: string; children: ReactNode; trailing?: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <span className="relative block">
        <Icon width={18} height={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
        {children}
        {trailing}
      </span>
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

/** Contraseña con botón para mostrar u ocultar lo escrito. */
export function PasswordField({ label = "Contraseña", hint, className, ...rest }: {
  label?: string; hint?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <IconField
      label={label}
      icon={LockIcon}
      hint={hint}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
          className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white/5 hover:text-slate-800"
        >
          {visible ? <EyeOffIcon width={18} height={18} /> : <EyeIcon width={18} height={18} />}
        </button>
      }
    >
      <input {...rest} type={visible ? "text" : "password"} className={cn(authInputClass, "pr-12", className)} />
    </IconField>
  );
}

/** Año actual calculado en el navegador, para que el pie se actualice solo cada año. */
export function CurrentYear() {
  return <span suppressHydrationWarning>{new Date().getFullYear()}</span>;
}
