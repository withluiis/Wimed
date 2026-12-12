"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authInputClass, IconField, PasswordField } from "@/components/auth-fields";
import { MailIcon } from "@/components/icons";
import { Alert, Button } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { getSupabase } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) {
      setError(friendlyError(error));
      setLoading(false);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-xl font-bold tracking-tight text-slate-900">Iniciar sesión</h2>
      {error && <Alert>{error}</Alert>}
      <IconField label="Correo" icon={MailIcon}>
        <input type="email" required autoComplete="email" inputMode="email" placeholder="nombre@redsalud.cl" value={email} onChange={(e) => setEmail(e.target.value)} className={authInputClass} />
      </IconField>
      <PasswordField required autoComplete="current-password" placeholder="Tu contraseña" value={password} onChange={(e) => setPassword(e.target.value)} />
      <Button type="submit" size="lg" className="btn-aqua w-full" loading={loading}>Iniciar sesión</Button>
      <p className="text-center text-sm text-slate-600">
        ¿No tienes cuenta? <Link href="/registro" className="font-semibold text-brand-700 hover:underline">Solicitar acceso</Link>
      </p>
    </form>
  );
}
