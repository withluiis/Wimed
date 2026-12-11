"use client";
import { useEffect, useState, type RefObject } from "react";
import { Button, inputClass } from "./ui";

/**
 * Campo para pistola lectora (emula teclado y termina con Enter) o escritura manual.
 * En computador queda enfocado para escanear de inmediato.
 */
export function ScanInput({ onSubmit, inputRef, placeholder, disabled }: {
  onSubmit: (value: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [value, setValue] = useState("");

  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) inputRef?.current?.focus();
  }, [inputRef]);

  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const v = value.trim();
        if (!v) return;
        onSubmit(v);
        setValue("");
        inputRef?.current?.focus();
      }}
    >
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="go"
        aria-label="Código de la caja"
        placeholder={placeholder ?? "Pistola lectora o escribe el código / nombre…"}
        className={`${inputClass} font-mono`}
      />
      <Button type="submit" disabled={disabled || !value.trim()}>Buscar</Button>
    </form>
  );
}
