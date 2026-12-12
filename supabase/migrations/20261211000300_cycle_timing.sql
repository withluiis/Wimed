-- WiMed · Fase 2: ciclos con número, duración estimada y hora de término guardada en el servidor.
-- Solo cambios aditivos: no se borra ni se modifica ningún dato existente.
--  * machine_cycles: número de ciclo, duración estimada y hora estimada de término.
--  * machine_overview: expone esos datos y la fase del ciclo ('running' / 'awaiting_confirmation').
--  * start_cycle(): registra el inicio de un ciclo (reutiliza load_machine, que se mantiene).
--  * register_movement(): ya no permite mover una caja a «En proceso» sin pasar por un equipo.

-- ---------------------------------------------------------------- columnas ---
alter table public.machine_cycles
  add column cycle_number text,
  add column expected_duration_min integer,
  add column expected_end_at timestamptz;

alter table public.machine_cycles
  add constraint machine_cycles_cycle_number_len
    check (cycle_number is null or char_length(cycle_number) between 1 and 30),
  add constraint machine_cycles_duration_range
    check (expected_duration_min is null or expected_duration_min between 1 and 720),
  add constraint machine_cycles_timing_pair
    check ((expected_duration_min is null) = (expected_end_at is null));

-- El número de ciclo no se repite dentro de un mismo equipo (los ciclos anulados no cuentan).
create unique index machine_cycles_machine_cycle_number_uq
  on public.machine_cycles (machine_id, lower(cycle_number))
  where cycle_number is not null and status <> 'aborted';

-- ------------------------------------------------------------------- vista ---
-- Se agregan columnas al final; se conserva security_invoker (respeta RLS de quien consulta).
create or replace view public.machine_overview with (security_invoker = true) as
select
  m.id, m.center_id, m.name, m.type, m.status, m.notes,
  c.id as cycle_id, c.started_at as cycle_started_at, c.started_by_name as cycle_started_by, c.program as cycle_program,
  (select count(*) from public.machine_cycle_items it where it.cycle_id = c.id and it.active) as items_count,
  c.cycle_number as cycle_number,
  c.expected_duration_min as cycle_duration_min,
  c.expected_end_at as cycle_expected_end_at,
  case
    when c.id is null then null
    when c.expected_end_at is not null and c.expected_end_at <= now() then 'awaiting_confirmation'
    else 'running'
  end as cycle_phase
from public.machines m
left join public.machine_cycles c on c.machine_id = m.id and c.status = 'running';

-- ---------------------------------------------------------------- start_cycle ---
create function public.start_cycle(
  p_machine uuid,
  p_instruments text[],
  p_cycle_number text,
  p_duration_min integer,
  p_program text default null,
  p_confirm_skip boolean default false
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_number text; v_cycle uuid;
begin
  v_me := private.require_staff();
  v_number := btrim(coalesce(p_cycle_number, ''));
  if char_length(v_number) not between 1 and 30 then raise exception 'INVALID_CYCLE_NUMBER'; end if;
  if p_duration_min is null or p_duration_min not between 1 and 720 then raise exception 'INVALID_DURATION'; end if;
  if exists (
    select 1 from public.machine_cycles
     where center_id = v_me.center_id and machine_id = p_machine
       and lower(cycle_number) = lower(v_number) and status <> 'aborted'
  ) then
    raise exception 'DUPLICATE_CYCLE_NUMBER';
  end if;

  -- Reutiliza todas las validaciones de carga (equipo disponible, etapa, una caja en un solo ciclo, máx. 60).
  v_cycle := public.load_machine(p_machine, p_instruments, p_program, p_confirm_skip);

  update public.machine_cycles
     set cycle_number = v_number,
         expected_duration_min = p_duration_min,
         expected_end_at = started_at + make_interval(mins => p_duration_min)
   where id = v_cycle;
  return v_cycle;
end $$;

revoke all on function public.start_cycle(uuid, text[], text, integer, text, boolean) from public, anon;
grant execute on function public.start_cycle(uuid, text[], text, integer, text, boolean) to authenticated;

-- ---------------------------------------------------- register_movement ------
-- Igual que antes, más: a «En proceso» solo se llega cargando un equipo (start_cycle / load_machine).
create or replace function public.register_movement(
  p_instrument text, p_to_location uuid, p_urgent boolean default null, p_notes text default null, p_confirm_skip boolean default false
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_inst public.instruments; v_to public.locations;
  v_from_kind public.location_kind; v_seq_ok boolean;
begin
  v_me := private.require_active();
  select * into v_inst from public.instruments
   where id = upper(btrim(p_instrument)) and center_id = v_me.center_id for update;
  if not found then raise exception 'INSTRUMENT_NOT_FOUND'; end if;
  select * into v_to from public.locations where id = p_to_location and center_id = v_me.center_id and is_active;
  if not found then raise exception 'LOCATION_NOT_FOUND'; end if;

  if v_inst.status = 'returned' then raise exception 'RETURNED_TO_PROVIDER'; end if;
  if v_inst.current_location_id = v_to.id then raise exception 'SAME_LOCATION'; end if;
  if exists (select 1 from public.machine_cycle_items where instrument_id = v_inst.id and active) then
    raise exception 'IN_MACHINE_CYCLE';
  end if;
  if v_to.kind = 'processing' then raise exception 'MACHINE_REQUIRED'; end if;
  if not private.role_can_move_to(v_me.role, v_to.kind) then raise exception 'FORBIDDEN_DESTINATION'; end if;
  if v_inst.status = 'out_of_service' and v_me.role not in ('admin', 'esterilizacion') then
    raise exception 'FORBIDDEN';
  end if;

  select kind into v_from_kind from public.locations where id = v_inst.current_location_id;
  v_seq_ok := v_from_kind is null or private.transition_ok(v_from_kind, v_to.kind);
  if not v_seq_ok and not p_confirm_skip then
    raise exception 'OUT_OF_SEQUENCE' using detail = v_from_kind::text || '>' || v_to.kind::text;
  end if;

  return private.do_move(v_inst, v_to, v_inst.current_location_id, 'move', p_urgent, p_notes,
                         v_me.id, v_me.full_name, null, null, not v_seq_ok);
end $$;
