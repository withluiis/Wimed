import type { LocationKind, Role } from "./types";

/**
 * Espejo de las reglas de la base de datos (private.transition_ok / role_can_move_to).
 * Solo sirve para avisar antes de enviar; la base de datos es la que decide.
 */
const TRANSITIONS = new Set([
  "or_room>or_room", "or_room>dirty", "or_room>sterile_or", "or_room>sterile_central", "or_room>out_of_service",
  "dirty>washing", "dirty>out_of_service",
  "washing>assembly", "washing>dirty", "washing>out_of_service",
  "assembly>processing", "assembly>washing", "assembly>out_of_service",
  "processing>sterile_central", "processing>sterile_or", "processing>assembly", "processing>out_of_service",
  "sterile_central>sterile_or", "sterile_central>or_room", "sterile_central>dirty", "sterile_central>assembly", "sterile_central>out_of_service",
  "sterile_or>or_room", "sterile_or>sterile_central", "sterile_or>dirty", "sterile_or>assembly", "sterile_or>out_of_service",
  "out_of_service>dirty", "out_of_service>washing", "out_of_service>assembly",
]);

export function isExpectedTransition(from: LocationKind | null, to: LocationKind): boolean {
  return from === null || TRANSITIONS.has(`${from}>${to}`);
}

export function roleCanMoveTo(role: Role, kind: LocationKind): boolean {
  if (role === "admin" || role === "esterilizacion") return true;
  return kind === "or_room" || kind === "dirty" || kind === "sterile_or";
}

export const isStaff = (role: Role) => role === "admin" || role === "esterilizacion";
