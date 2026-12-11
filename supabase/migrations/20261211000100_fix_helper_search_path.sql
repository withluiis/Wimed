-- Fija search_path vacío en las funciones auxiliares puras (aviso "function_search_path_mutable" del linter de Supabase).
alter function private.block_mutation() set search_path = '';
alter function private.protect_instrument_id() set search_path = '';
alter function private.role_can_move_to(public.app_role, public.location_kind) set search_path = '';
alter function private.transition_ok(public.location_kind, public.location_kind) set search_path = '';
alter function private.derive_status(public.location_kind, timestamptz, timestamptz) set search_path = '';
alter function private.machine_stage(public.machine_type) set search_path = '';
