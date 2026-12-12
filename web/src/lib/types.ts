export type Role = "admin" | "esterilizacion" | "enfermeria" | "tecnico" | "pabellon";
export type ProfileStatus = "pending" | "active" | "disabled";
export type LocationKind =
  | "dirty" | "washing" | "assembly" | "processing" | "sterile_central"
  | "sterile_or" | "or_room" | "out_of_service" | "external_out";
export type InstrumentStatus =
  | "dirty" | "washing" | "assembling" | "processing" | "sterile" | "in_use"
  | "review" | "out_of_service" | "returned";
export type EffectiveStatus = InstrumentStatus | "expired";
export type MachineType = "autoclave" | "washer" | "peroxide" | "ultrasound" | "other";
export type MachineStatus = "available" | "in_use" | "maintenance" | "out_of_service";
export type MovementAction =
  | "created" | "intake" | "move" | "correction" | "machine_load" | "machine_unload"
  | "urgent_on" | "urgent_off" | "return_to_provider" | "hold" | "hold_release";
export type IncidentKind = "cycle_failure" | "indicator_failure" | "mechanical" | "other";
export type IncidentStatus = "open" | "resolved";
export type IncidentOutcome = "operational" | "maintenance" | "out_of_service";

export interface Profile {
  id: string;
  center_id: string;
  full_name: string;
  role: Role;
  status: ProfileStatus;
  created_at: string;
}

export interface AppLocation {
  id: string;
  code: string;
  name: string;
  kind: LocationKind;
  sort_order: number;
}

export interface InstrumentOverview {
  id: string;
  center_id: string;
  name: string;
  specialty: string | null;
  ownership: "own" | "external";
  provider_id: string | null;
  provider_name: string | null;
  loan_batch_id: string | null;
  status: InstrumentStatus;
  effective_status: EffectiveStatus;
  current_location_id: string | null;
  location_code: string | null;
  location_name: string | null;
  location_kind: LocationKind | null;
  pieces_expected: number;
  pieces_actual: number;
  is_operational: boolean;
  sterilized_at: string | null;
  expires_at: string | null;
  is_expired: boolean;
  is_urgent: boolean;
  urgent_set_at: string | null;
  urgent_set_by_name: string | null;
  urgent_reason: string | null;
  notes: string | null;
  last_updated_by_name: string | null;
  updated_at: string;
  created_at: string;
  in_machine_name: string | null;
  in_cycle_id: string | null;
  /** Retención por un incidente de equipo (null = no está retenida). */
  held_incident_id: string | null;
  held_at: string | null;
  held_reason: string | null;
  held_machine_name: string | null;
}

export interface MovementRow {
  id: string;
  instrument_id: string;
  instrument_name: string;
  action: MovementAction;
  from_location_id: string | null;
  from_location_name: string | null;
  to_location_id: string | null;
  to_location_name: string | null;
  to_location_kind: LocationKind | null;
  machine_name: string | null;
  operator_id: string | null;
  operator_name: string;
  is_urgent: boolean;
  out_of_sequence: boolean;
  notes: string | null;
  corrects_movement_id: string | null;
  was_corrected: boolean;
  created_at: string;
}

export interface MachineOverview {
  id: string;
  name: string;
  type: MachineType;
  status: MachineStatus;
  notes: string | null;
  cycle_id: string | null;
  cycle_started_at: string | null;
  cycle_started_by: string | null;
  cycle_program: string | null;
  items_count: number;
  cycle_number: string | null;
  cycle_duration_min: number | null;
  cycle_expected_end_at: string | null;
  cycle_phase: "running" | "awaiting_confirmation" | null;
  /** Equipo bloqueado: tiene un incidente abierto que esterilización debe evaluar. */
  blocked: boolean;
  incident_id: string | null;
  incident_kind: IncidentKind | null;
  incident_description: string | null;
  incident_opened_at: string | null;
  incident_opened_by: string | null;
  incident_cycle_id: string | null;
  incident_held_pending: number;
}

export interface IncidentRow {
  id: string;
  machine_id: string;
  cycle_id: string | null;
  kind: IncidentKind;
  description: string;
  status: IncidentStatus;
  opened_at: string;
  opened_by_name: string;
  held_count: number;
  resolved_at: string | null;
  resolved_by_name: string | null;
  outcome: IncidentOutcome | null;
  resolution_notes: string | null;
  machines: { name: string } | null;
}

export interface LocationCount {
  location_id: string;
  code: string;
  name: string;
  kind: LocationKind;
  sort_order: number;
  total: number;
  urgent: number;
}

export interface Provider {
  id: string;
  name: string;
  code: string;
  tax_id: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  is_active: boolean;
}
