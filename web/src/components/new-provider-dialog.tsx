"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import type { Provider } from "@/lib/types";
import { useApp } from "./app-context";
import { Modal } from "./modal";
import { useToast } from "./toast";
import { Alert, Button, Field, inputClass } from "./ui";

/** Sugiere un código corto (2–8 letras/números) a partir del nombre de la empresa. */
function suggestCode(name: string) {
  const words = name.toUpperCase().normalize("NFD").replace(/[^A-Z0-9 ]/g, "").split(/\s+/).filter(Boolean);
  const code = words.length > 1 ? words.map((w) => w[0]).join("") : (words[0] ?? "").slice(0, 4);
  return code.slice(0, 8);
}

export function NewProviderDialog({ open, onClose, onCreated }: {
  open: boolean; onClose: () => void; onCreated?: (p: Provider) => void;
}) {
  const { profile } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [taxId, setTaxId] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    const { data, error } = await getSupabase().from("providers").insert({
      center_id: profile.center_id, name: name.trim(), code: code.trim().toUpperCase(),
      tax_id: taxId.trim() || null, contact_name: contact.trim() || null, phone: phone.trim() || null, email: email.trim() || null,
    }).select("id, name, code, tax_id, contact_name, phone, email, notes, is_active").single();
    setLoading(false);
    if (error) return setError(friendlyError(error));
    toast.success(`Proveedor «${name.trim()}» creado`);
    onCreated?.(data as Provider);
    setName(""); setCode(""); setCodeTouched(false); setTaxId(""); setContact(""); setPhone(""); setEmail("");
    onClose();
    router.refresh();
  }

  return (
    <Modal open={open} onClose={onClose} title="Nuevo proveedor externo">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Empresa"><input required minLength={2} maxLength={120} value={name} onChange={(e) => { setName(e.target.value); if (!codeTouched) setCode(suggestCode(e.target.value)); }} className={inputClass} /></Field>
        <Field label="Código corto" hint="2–8 letras o números. Se usa en el código de sus cajas: EXT-CÓDIGO-001.">
          <input required pattern="[A-Za-z0-9]{2,8}" maxLength={8} value={code} onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toUpperCase()); }} className={`${inputClass} font-mono`} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="RUT (opcional)"><input value={taxId} onChange={(e) => setTaxId(e.target.value)} maxLength={20} className={inputClass} /></Field>
          <Field label="Contacto (opcional)"><input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} className={inputClass} /></Field>
          <Field label="Teléfono (opcional)"><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} className={inputClass} /></Field>
          <Field label="Correo (opcional)"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} className={inputClass} /></Field>
        </div>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" loading={loading}>Crear proveedor</Button></div>
      </form>
    </Modal>
  );
}
