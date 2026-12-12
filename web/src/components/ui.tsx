import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { KIND_META, STATUS_META, TONE_CLASSES, type Tone } from "@/lib/labels";
import type { EffectiveStatus, LocationKind } from "@/lib/types";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "success";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-500 shadow-sm",
  secondary: "bg-card text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50",
  danger: "bg-danger text-white hover:bg-danger-hover shadow-sm",
  success: "bg-ok text-white hover:bg-ok-hover shadow-sm",
  ghost: "text-slate-700 hover:bg-slate-100",
};
const SIZES: Record<Size, string> = {
  sm: "px-3 py-1.5 text-sm",
  md: "px-4 py-2.5 text-sm",
  lg: "px-5 py-3.5 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition select-none active:scale-[.98]",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
    "disabled:cursor-not-allowed disabled:opacity-50",
    VARIANTS[variant], SIZES[size], extra,
  );
}

export function Button({
  variant = "primary", size = "md", loading, className, children, disabled, type = "button", ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button type={type} disabled={disabled || loading} className={buttonClass(variant, size, className)} {...rest}>
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "primary", size = "md", className, ...rest
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("animate-spin", className ?? "h-5 w-5")} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity=".25" />
      <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Card({ className, children, ...rest }: ComponentProps<"section">) {
  return (
    <section className={cn("rounded-xl bg-card shadow-sm ring-1 ring-slate-200/80", className)} {...rest}>
      {children}
    </section>
  );
}

export function Badge({ tone = "slate", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", TONE_CLASSES[tone], className)}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: EffectiveStatus }) {
  const m = STATUS_META[status];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export function KindBadge({ kind }: { kind: LocationKind }) {
  const m = KIND_META[kind];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export function UrgentBadge({ className }: { className?: string }) {
  return (
    <span className={cn("pulse-urgent inline-flex items-center gap-1 rounded-full bg-danger px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-white", className)}>
      Urgente
    </span>
  );
}

/** Caja retenida por un incidente de equipo: no puede ir a central estéril ni a pabellón hasta ser evaluada. */
export function HeldBadge({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-red-700 ring-1 ring-inset ring-red-500/40", className)}>
      Retenida
    </span>
  );
}

export const inputClass =
  "block w-full rounded-lg border-0 bg-card px-3 py-2.5 text-slate-900 shadow-sm ring-1 ring-slate-300 placeholder:text-slate-400 " +
  "focus:ring-2 focus:ring-brand-600 disabled:bg-slate-50 disabled:text-slate-500";

export function Field({ label, hint, error, children, className }: {
  label: string; hint?: string; error?: string | null; children: ReactNode; className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-700">{error}</span>}
    </label>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-card/60 px-6 py-10 text-center">
      <p className="font-semibold text-slate-700">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function Alert({ tone = "red", children }: { tone?: "red" | "amber" | "green" | "blue"; children: ReactNode }) {
  const map = {
    red: "bg-red-500/10 text-red-800 ring-red-500/30",
    amber: "bg-amber-500/10 text-amber-900 ring-amber-500/30",
    green: "bg-emerald-500/10 text-emerald-800 ring-emerald-500/30",
    blue: "bg-sky-500/10 text-sky-900 ring-sky-500/30",
  };
  return <div role="alert" className={cn("rounded-lg px-3.5 py-2.5 text-sm ring-1", map[tone])}>{children}</div>;
}
