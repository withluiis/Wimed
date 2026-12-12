import type { EffectiveStatus, IncidentKind, IncidentOutcome, LocationKind, MachineStatus, MachineType, MovementAction, Role } from "./types";

export type Tone = "green" | "amber" | "red" | "blue" | "indigo" | "violet" | "teal" | "slate" | "orange";

/** Pastillas discretas: fondo apenas teñido, texto y borde del color (sin recuadros saturados). */
export const TONE_CLASSES: Record<Tone, string> = {
  green: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25",
  amber: "bg-amber-500/10 text-amber-800 ring-amber-500/25",
  red: "bg-red-500/10 text-red-700 ring-red-500/25",
  blue: "bg-sky-500/10 text-sky-700 ring-sky-500/25",
  indigo: "bg-indigo-500/10 text-indigo-700 ring-indigo-500/25",
  violet: "bg-violet-500/10 text-violet-700 ring-violet-500/25",
  teal: "bg-brand-500/10 text-brand-700 ring-brand-500/25",
  slate: "bg-slate-500/10 text-slate-700 ring-slate-500/25",
  orange: "bg-orange-500/10 text-orange-700 ring-orange-500/25",
};

/** Acentos para tarjetas oscuras uniformes (punto de color y texto del indicador). */
export const TONE_ACCENT: Record<Tone, { dot: string; text: string; bar: string }> = {
  green: { dot: "bg-emerald-500", text: "text-emerald-700", bar: "bg-emerald-500" },
  amber: { dot: "bg-amber-500", text: "text-amber-700", bar: "bg-amber-500" },
  red: { dot: "bg-red-500", text: "text-red-700", bar: "bg-red-500" },
  blue: { dot: "bg-sky-500", text: "text-sky-700", bar: "bg-sky-500" },
  indigo: { dot: "bg-indigo-500", text: "text-indigo-700", bar: "bg-indigo-500" },
  violet: { dot: "bg-violet-500", text: "text-violet-700", bar: "bg-violet-500" },
  teal: { dot: "bg-brand-500", text: "text-brand-700", bar: "bg-brand-500" },
  slate: { dot: "bg-slate-500", text: "text-slate-600", bar: "bg-slate-500" },
  orange: { dot: "bg-orange-500", text: "text-orange-700", bar: "bg-orange-500" },
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrador",
  esterilizacion: "Esterilización",
  enfermeria: "Enfermería",
  tecnico: "Técnico (TENS)",
  pabellon: "Personal de pabellón",
};
export const ROLE_OPTIONS = Object.keys(ROLE_LABELS) as Role[];
/** Cargos que una persona puede pedir al registrarse (admin solo lo asigna otro admin). */
export const SIGNUP_ROLES: Role[] = ["esterilizacion", "enfermeria", "tecnico", "pabellon"];

export const STATUS_META: Record<EffectiveStatus, { label: string; tone: Tone }> = {
  sterile: { label: "Estéril", tone: "green" },
  expired: { label: "Vencida", tone: "amber" },
  dirty: { label: "Sucia (por reprocesar)", tone: "orange" },
  washing: { label: "En lavado", tone: "blue" },
  assembling: { label: "En armado", tone: "indigo" },
  processing: { label: "En proceso", tone: "violet" },
  in_use: { label: "En uso (pabellón)", tone: "teal" },
  review: { label: "En revisión", tone: "amber" },
  out_of_service: { label: "Fuera de servicio", tone: "slate" },
  returned: { label: "Devuelta al proveedor", tone: "slate" },
};

export const KIND_META: Record<LocationKind, { label: string; tone: Tone }> = {
  dirty: { label: "Área sucia", tone: "orange" },
  washing: { label: "Lavado", tone: "blue" },
  assembly: { label: "Armado", tone: "indigo" },
  processing: { label: "En proceso", tone: "violet" },
  sterile_central: { label: "Estéril · Central", tone: "green" },
  sterile_or: { label: "Estéril · Pabellón", tone: "green" },
  or_room: { label: "Pabellón", tone: "teal" },
  out_of_service: { label: "Fuera de servicio", tone: "slate" },
  external_out: { label: "Devuelta", tone: "slate" },
};

/** Orden del flujo para pintar el panel. */
export const FLOW_KINDS: LocationKind[] = ["dirty", "washing", "assembly", "processing", "sterile_central", "sterile_or"];

export const MACHINE_TYPE_LABELS: Record<MachineType, { one: string; many: string }> = {
  autoclave: { one: "Autoclave", many: "Autoclaves" },
  washer: { one: "Lavadora", many: "Lavadoras" },
  peroxide: { one: "Esterilizador de peróxido", many: "Esterilizadores de peróxido" },
  ultrasound: { one: "Ultrasonido", many: "Ultrasonidos" },
  other: { one: "Otro equipo", many: "Otros equipos" },
};
export const MACHINE_TYPES = Object.keys(MACHINE_TYPE_LABELS) as MachineType[];
/** Equipos que admiten cargar cajas (el resto solo lleva disponibilidad). */
export const LOADABLE: MachineType[] = ["autoclave", "peroxide", "washer", "ultrasound"];

export const MACHINE_STATUS_META: Record<MachineStatus, { label: string; tone: Tone }> = {
  available: { label: "Disponible", tone: "green" },
  in_use: { label: "En proceso", tone: "blue" },
  maintenance: { label: "En mantención", tone: "slate" },
  out_of_service: { label: "Fuera de servicio", tone: "slate" },
};

export const ACTION_LABELS: Record<MovementAction, string> = {
  created: "Alta de caja",
  intake: "Ingreso externo",
  move: "Traslado",
  correction: "Corrección",
  machine_load: "Cargada en equipo",
  machine_unload: "Retirada de equipo",
  urgent_on: "Marcada URGENTE",
  urgent_off: "Urgencia retirada",
  return_to_provider: "Devuelta al proveedor",
  hold: "Retenida por incidente",
  hold_release: "Retención levantada",
};

export const INCIDENT_KIND_LABELS: Record<IncidentKind, string> = {
  cycle_failure: "Ciclo fallido",
  indicator_failure: "Falla de indicador (químico o biológico)",
  mechanical: "Falla mecánica o eléctrica",
  other: "Otro problema",
};

export const INCIDENT_OUTCOME_LABELS: Record<IncidentOutcome, { label: string; hint: string; tone: Tone }> = {
  operational: { label: "Operativo", hint: "El equipo vuelve a quedar disponible.", tone: "green" },
  maintenance: { label: "A mantención", hint: "Queda en mantención hasta que lo dejes disponible.", tone: "slate" },
  out_of_service: { label: "Fuera de servicio", hint: "No se usa hasta nuevo aviso.", tone: "slate" },
};

/** Dominio de correo autorizado para registrarse (la base de datos lo exige de todas formas). */
export const ALLOWED_EMAIL_DOMAIN = "redsalud.cl";
