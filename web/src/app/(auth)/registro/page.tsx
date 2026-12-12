"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authInputClass, IconField, PasswordField } from "@/components/auth-fields";
import { BadgeIcon, MailIcon, UserIcon } from "@/components/icons";
import { Alert, Button } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { ALLOWED_EMAIL_DOMAIN, ROLE_LABELS, SIGNUP_ROLES } from "@/lib/labels";
import { getSupabase } from "@/lib/supabase/client";
import type { Role } from "@/lib/types";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("tecnico");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.endsWith(`@${ALLOWED_EMAIL_DOMAIN}`) || cleanEmail.split("@").length !== 2)
      return setError(`Solo se aceptan correos institucionales @${ALLOWED_EMAIL_DOMAIN}.`);
    if (password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    setLoading(true);
    const { data, error } = await getSupabase().auth.signUp({
      email: cleanEmail,
      password,
      // El cargo es solo una solicitud: el administrador define el rol real al aprobar.
      options: {
        data: { full_name: fullName.trim(), requested_role: role },
        // Tras confirmar el correo, la persona vuelve a una página de WiMed que le explica los pasos siguientes.
        emailRedirectTo: `${window.location.origin}/confirmado`,
      },
    });
    setLoading(false);
    if (error) return setError(friendlyError(error));
    if (data.session) {
      router.replace("/");
      router.refresh();
    } else {
      setDone(true);
    }
  }

  if (done) {
    return (
      <div className="space-y-4 text-center">
        <h2 className="text-xl font-bold text-slate-900">Solicitud enviada</h2>
        <p className="text-sm text-slate-600">
          Te enviamos un correo para confirmar tu dirección. Llega de <strong className="text-slate-800">Supabase Auth</strong> con
          el asunto <strong className="text-slate-800">«Confirm your email address»</strong> (está en inglés, es normal).
          Si no lo ves, revisa la carpeta de spam o correo no deseado.
        </p>
        <p className="text-sm text-slate-600">
          Después de confirmar, un administrador revisará tu solicitud y activará tu cuenta antes de que puedas usar WiMed.
        </p>
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">Volver a ingresar</Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900">Solicitar acceso</h2>
      {error && <Alert>{error}</Alert>}
      <IconField label="Nombre completo" icon={UserIcon}>
        <input required minLength={2} maxLength={120} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={authInputClass} />
      </IconField>
      <IconField label="Correo institucional" icon={MailIcon} hint={`Debe terminar en @${ALLOWED_EMAIL_DOMAIN}.`}>
        <input type="email" required autoComplete="email" inputMode="email" placeholder={`nombre@${ALLOWED_EMAIL_DOMAIN}`} value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass} />
      </IconField>
      <PasswordField required minLength={8} autoComplete="new-password" hint="Mínimo 8 caracteres." value={password} onChange={(e) => setPassword(e.target.value)} />
      <IconField label="Cargo" icon={BadgeIcon} hint="Un administrador confirmará tu perfil.">
        <select value={role} onChange={(e) => setRole(e.target.value as Role)} className={authInputClass}>
          {SIGNUP_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
      </IconField>
      <Button type="submit" size="lg" className="btn-aqua w-full" loading={loading}>Enviar solicitud</Button>
      <p className="text-center text-sm text-slate-600">
        ¿Ya tienes cuenta? <Link href="/login" className="font-semibold text-brand-700 hover:underline">Ingresar</Link>
      </p>
    </form>
  );
}
