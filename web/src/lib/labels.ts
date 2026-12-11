import type { EffectiveStatus, LocationKind, MachineStatus, MachineType, MovementAction, Role } from "./types";

export type Tone = "green" | "amber" | "red" | "blue" | "indigo" | "violet" | "teal" | "slate" | "orange";

export const TONE_CLASSES: Record<Tone, string> = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-900 ring-amber-600/25",
  red: "bg-red-50 text-red-800 ring-red-600/25",
  blue: "bg-sky-50 text-sky-800 ring-sky-600/20",
  indigo: "bg-indigo-50 text-indigo-800 ring-indigo-600/20",
  violet: "bg-violet-50 text-violet-800 ring-violet-600/20",
  teal: "bg-brand-50 text-brand-800 ring-brand-600/20",
  slate: "bg-slate-100 text-slate-700 ring-slate-500/20",
  orange: "bg-orange-50 text-orange-800 ring-orange-600/25",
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
  in_use: { label: "En uso", tone: "violet" },
  maintenance: { label: "En mantención", tone: "amber" },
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
};

/** Dominio de correo autorizado para registrarse (la base de datos lo exige de todas formas). */
export const ALLOWED_EMAIL_DOMAIN = "redsalud.cl";
