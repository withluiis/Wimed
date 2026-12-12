const MESSAGES: Record<string, string> = {
  NOT_ACTIVE: "Tu cuenta aún no está activa. Pide a un administrador que la apruebe.",
  FORBIDDEN: "Tu perfil no tiene permiso para esta acción.",
  FORBIDDEN_DESTINATION: "Tu perfil no puede dejar cajas en ese lugar.",
  INSTRUMENT_NOT_FOUND: "No existe una caja con ese código.",
  LOCATION_NOT_FOUND: "Ese lugar no existe o está desactivado.",
  SAME_LOCATION: "La caja ya está registrada en ese lugar.",
  IN_MACHINE_CYCLE: "La caja está dentro de un equipo. Finaliza el ciclo o retírala del equipo primero.",
  RETURNED_TO_PROVIDER: "Esa caja ya fue devuelta al proveedor.",
  OUT_OF_SEQUENCE: "Se está saltando una etapa del proceso.",
  NOT_STERILIZED: "La caja no tiene esterilización vigente: debe pasar por «En proceso» antes de quedar estéril.",
  NOT_OPERATIONAL: "La caja está marcada como NO operativa (piezas faltantes o en revisión).",
  NOT_REPROCESSABLE: "Solo se puede marcar urgente una caja que está en reproceso (sucia, lavado, armado o en proceso).",
  NO_CHANGE: "No hay cambios: la caja ya tenía ese estado.",
  NOT_CORRECTABLE: "Solo se pueden corregir traslados normales.",
  NOT_LATEST: "Solo se puede corregir el último movimiento de la caja.",
  ALREADY_CORRECTED: "Ese movimiento ya fue corregido.",
  REASON_REQUIRED: "Escribe el motivo o la justificación (mínimo 3 letras).",
  MACHINE_NOT_AVAILABLE: "El equipo no está disponible.",
  MACHINE_BUSY: "El equipo tiene un ciclo en curso.",
  MACHINE_NOT_FOUND: "No se encontró el equipo.",
  UNSUPPORTED_MACHINE_TYPE: "Este tipo de equipo solo sirve para llevar la disponibilidad; no admite cargar cajas.",
  WRONG_STAGE: "La caja no está en la etapa que corresponde a este equipo.",
  USE_FINISH_CYCLE: "Para dejar cajas estériles finaliza el ciclo del equipo.",
  NO_INSTRUMENTS: "Agrega al menos una caja.",
  TOO_MANY_INSTRUMENTS: "Máximo 60 cajas por ciclo.",
  CYCLE_NOT_RUNNING: "El ciclo ya no está en curso.",
  INSTRUMENT_NOT_IN_CYCLE: "La caja no está dentro de ese ciclo.",
  DUPLICATE_ID: "Ya existe una caja con ese código.",
  NOT_EXTERNAL: "Solo se pueden devolver cajas de proveedores externos.",
  IN_USE: "La caja está en uso en un pabellón.",
  NO_ITEMS: "Agrega al menos una caja al ingreso.",
  TOO_MANY_ITEMS: "Máximo 100 cajas por ingreso.",
  ITEM_NAME_REQUIRED: "Todas las cajas necesitan un nombre.",
  PROVIDER_NOT_FOUND: "No se encontró el proveedor.",
  CANNOT_CHANGE_SELF: "No puedes cambiar tu propio rol ni desactivarte.",
  USER_NOT_FOUND: "No se encontró el usuario.",
  EMAIL_DOMAIN_NOT_ALLOWED: "Solo se aceptan correos institucionales @redsalud.cl.",
  MACHINE_REQUIRED: "Para dejar una caja «En proceso» hay que elegir el equipo (autoclave o STERRAD) e iniciar su ciclo.",
  INVALID_CYCLE_NUMBER: "Escribe el número de ciclo (hasta 30 caracteres).",
  INVALID_DURATION: "La duración debe estar entre 1 y 720 minutos.",
  DUPLICATE_CYCLE_NUMBER: "Ese número de ciclo ya se registró en este equipo.",
  MACHINE_BLOCKED: "El equipo está bloqueado por un incidente abierto. Esterilización debe evaluarlo antes de volver a usarlo.",
  BOX_HELD: "La caja está retenida por un incidente de equipo: no puede ir a central estéril ni a pabellón hasta que esterilización la evalúe.",
  NOT_HELD: "La caja no está retenida.",
  INVALID_DESCRIPTION: "Describe el incidente (entre 3 y 500 caracteres).",
  INCIDENT_ALREADY_OPEN: "Este equipo ya tiene un incidente abierto.",
  INCIDENT_NOT_FOUND: "No se encontró el incidente.",
  INCIDENT_NOT_OPEN: "Ese incidente ya fue evaluado y cerrado.",
  OUTCOME_REQUIRED: "Elige el resultado de la evaluación del equipo.",
  HELD_BOXES_PENDING: "Aún quedan cajas retenidas por evaluar: reprocésalas o libéralas antes de cerrar el incidente.",
  CYCLE_NOT_FOUND: "Ese ciclo no corresponde a este equipo.",
  INVALID_PREFIX: "El prefijo solo admite letras, números y guion (máx. 12).",
};

export interface DbError {
  message?: string;
  details?: string | null;
  code?: string;
}

/** Token de error de negocio (ej. "OUT_OF_SEQUENCE") si el mensaje lo es. */
export function errorToken(err: unknown): string | null {
  const msg = (err as DbError | null)?.message;
  return msg && /^[A-Z_]+$/.test(msg) ? msg : null;
}

export function errorDetail(err: unknown): string | null {
  return (err as DbError | null)?.details ?? null;
}

export function friendlyError(err: unknown): string {
  const e = err as DbError | null;
  const token = errorToken(err);
  if (token && MESSAGES[token]) {
    const detail = e?.details && /^[A-Z0-9][A-Z0-9_.-]+$/.test(e.details) ? ` (${e.details})` : "";
    return MESSAGES[token] + detail;
  }
  if (e?.code === "42501" || e?.message?.includes("permission denied") || e?.message?.includes("row-level security"))
    return "No tienes permiso para realizar esta acción.";
  if (e?.code === "23505") return "Ya existe un registro con ese nombre o código.";
  if (e?.code === "23514" || e?.code === "22P02") return "Algún dato no cumple el formato permitido. Revisa los campos.";
  if (e?.message?.toLowerCase().includes("failed to fetch")) return "Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.";
  if (e?.message?.includes("Invalid login credentials")) return "Correo o contraseña incorrectos.";
  if (e?.message?.includes("Email not confirmed")) return "Debes confirmar tu correo antes de ingresar (revisa tu bandeja).";
  // Supabase oculta el detalle del trigger de alta: lo más probable es el dominio del correo.
  if (e?.message?.includes("Database error saving new user")) return "No se pudo crear la cuenta. Usa tu correo institucional @redsalud.cl.";
  if (e?.message?.includes("User already registered")) return "Ese correo ya está registrado.";
  return "No se pudo completar la acción. Intenta nuevamente.";
}
