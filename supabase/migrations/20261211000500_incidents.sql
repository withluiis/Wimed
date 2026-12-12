-- WiMed · Fase 3: incidentes de equipos y retención de cajas.
-- Solo cambios aditivos: no se borra ni se modifica ningún dato existente.
--  * machine_incidents: registro de incidentes por equipo (abierto → evaluado/resuelto).
--  * Un equipo con incidente abierto queda BLOQUEADO (derivado, sin estado nuevo): no admite ciclos nuevos.
--  * instruments: 2 columnas de retención. Una caja retenida no puede ir a central estéril, pabellón ni
--    bodega estéril de pabellón hasta que esterilización la evalúe.
--  * open_incident / release_held_box / resolve_incident: únicas formas de abrir, evaluar y cerrar.
--  * finish_cycle: un ciclo marcado como fallido abre un incidente solo y bloquea el equipo.
--  * Historial de la caja: nuevas acciones 'hold' (retenida) y 'hold_release' (retención levantada).

-- -------------------------------------------------------------------- tipos ---
alter type public.movement_action add value if not exists 'hold';
alter type public.movement_action add value if not exists 'hold_release';

create type public.incident_kind as enum ('cycle_failure', 'indicator_failure', 'mechanical', 'other');
create type public.incident_status as enum ('open', 'resolved');
create type public.incident_outcome as enum ('operational', 'maintenance', 'out_of_service');

-- -------------------------------------------------------------------- tabla ---
create table public.machine_incidents (
  id uuid primary key default gen_random_uuid(),
  center_id text not null references public.centers (id),
  machine_id uuid not null references public.machines (id),
  cycle_id uuid references public.machine_cycles (id),
  kind public.incident_kind not null,
  description text not null check (char_length(btrim(description)) between 3 and 500),
  status public.incident_status not null default 'open',
  opened_at timestamptz not null default now(),
  opened_by uuid,                                   -- sin FK: el historial sobrevive si se borra el usuario
  opened_by_name text not null,
  held_count integer not null default 0 check (held_count >= 0),   -- cajas retenidas al abrir
  resolved_at timestamptz,
  resolved_by uuid,
  resolved_by_name text,
  outcome public.incident_outcome,
  resolution_notes text check (char_length(resolution_notes) <= 500),
  constraint machine_incidents_resolution_complete check (
    (status = 'open' and resolved_at is null and outcome is null)
    or (status = 'resolved' and resolved_at is not null and outcome is not null and resolved_by_name is not null)
  )
);
-- Un solo incidente abierto por equipo.
create unique index one_open_incident_per_machine on public.machine_incidents (machine_id) where status = 'open';
create index machine_incidents_center_idx on public.machine_incidents (center_id, opened_at desc);
create index machine_incidents_machine_idx on public.machine_incidents (machine_id, opened_at desc);

alter table public.machine_incidents enable row level security;
create policy machine_incidents_select on public.machine_incidents for select to authenticated
  using (center_id = (select private.my_center()));
grant select on public.machine_incidents to authenticated;   -- las escrituras solo pasan por las funciones

create trigger machine_incidents_no_delete before delete on public.machine_incidents
  for each row execute function private.block_mutation();
create trigger audit_machine_incidents after insert or update on public.machine_incidents
  for each row execute function private.audit_row();

-- ------------------------------------------------- retención en las cajas ----
alter table public.instruments
  add column held_incident_id uuid references public.machine_incidents (id),
  add column held_at timestamptz;
alter table public.instruments
  add constraint instruments_held_pair check ((held_incident_id is null) = (held_at is null));
create index instruments_held_idx on public.instruments (held_incident_id) where held_incident_id is not null;

-- ------------------------------------------- bloqueo de equipos con incidente --
create function private.block_cycle_on_blocked_machine() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.machine_incidents where machine_id = new.machine_id and status = 'open') then
    raise exception 'MACHINE_BLOCKED';
  end if;
  return new;
end $$;
create trigger machine_cycles_blocked before insert on public.machine_cycles
  for each row execute function private.block_cycle_on_blocked_machine();

create function private.block_status_on_blocked_machine() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.machine_incidents where machine_id = new.id and status = 'open') then
    raise exception 'MACHINE_BLOCKED';
  end if;
  return new;
end $$;
create trigger machines_status_blocked before update of status on public.machines
  for each row execute function private.block_status_on_blocked_machine();

revoke all on function private.block_cycle_on_blocked_machine(), private.block_status_on_blocked_machine() from public, anon, authenticated;

-- ------------------------------------------------------------------ vistas ---
-- Solo se agregan columnas al final; se conserva security_invoker.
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
  end as cycle_phase,
  (inc.id is not null) as blocked,
  inc.id as incident_id,
  inc.kind as incident_kind,
  inc.description as incident_description,
  inc.opened_at as incident_opened_at,
  inc.opened_by_name as incident_opened_by,
  inc.cycle_id as incident_cycle_id,
  (select count(*) from public.instruments hi where hi.held_incident_id = inc.id) as incident_held_pending
from public.machines m
left join public.machine_cycles c on c.machine_id = m.id and c.status = 'running'
left join public.machine_incidents inc on inc.machine_id = m.id and inc.status = 'open';

create or replace view public.instrument_overview with (security_invoker = true) as
select
  i.id, i.center_id, i.name, i.specialty, i.ownership,
  i.provider_id, p.name as provider_name, i.loan_batch_id,
  i.status,
  case when i.status = 'sterile' and i.expires_at is not null and i.expires_at < now() then 'expired' else i.status::text end as effective_status,
  i.current_location_id, l.code as location_code, l.name as location_name, l.kind as location_kind,
  i.pieces_expected, i.pieces_actual, i.is_operational,
  i.sterilized_at, i.expires_at,
  (i.expires_at is not null and i.expires_at < now()) as is_expired,
  i.is_urgent, i.urgent_set_at, i.urgent_set_by_name, i.urgent_reason,
  i.notes, i.last_updated_by_name, i.updated_at, i.created_at,
  (select m.name from public.machine_cycle_items it
     join public.machine_cycles c on c.id = it.cycle_id
     join public.machines m on m.id = c.machine_id
   where it.instrument_id = i.id and it.active limit 1) as in_machine_name,
  (select it.cycle_id from public.machine_cycle_items it where it.instrument_id = i.id and it.active limit 1) as in_cycle_id,
  i.held_incident_id,
  i.held_at,
  hi.description as held_reason,
  hm.name as held_machine_name
from public.instruments i
left join public.locations l on l.id = i.current_location_id
left join public.providers p on p.id = i.provider_id
left join public.machine_incidents hi on hi.id = i.held_incident_id
left join public.machines hm on hm.id = hi.machine_id;


-- ------------------------------------------------------- do_move (retención) --
-- Igual que antes, más: BOX_HELD para cajas retenidas y la retención se levanta al reprocesar.

create or replace function private.do_move(
  p_inst public.instruments,
  p_to public.locations,
  p_from uuid,
  p_action public.movement_action,
  p_urgent boolean,
  p_notes text,
  p_op uuid,
  p_op_name text,
  p_machine uuid default null,
  p_cycle uuid default null,
  p_out_of_seq boolean default false,
  p_corrects uuid default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_from_kind public.location_kind;
  v_sterilized timestamptz := p_inst.sterilized_at;
  v_expires timestamptz := p_inst.expires_at;
  v_urgent boolean := p_inst.is_urgent;
  v_urgent_at timestamptz := p_inst.urgent_set_at;
  v_urgent_by uuid := p_inst.urgent_set_by;
  v_urgent_by_name text := p_inst.urgent_set_by_name;
  v_urgent_reason text := p_inst.urgent_reason;
  v_shelf integer;
  v_id uuid := gen_random_uuid();
begin
  select kind into v_from_kind from public.locations where id = p_inst.current_location_id;

  if not p_inst.is_operational and p_to.kind in ('or_room', 'sterile_or', 'sterile_central') then
    raise exception 'NOT_OPERATIONAL';
  end if;

  -- Caja retenida por un incidente: no puede ir a central estéril, bodega estéril de pabellón ni pabellón.
  if p_inst.held_incident_id is not null and p_to.kind in ('or_room', 'sterile_or', 'sterile_central') then
    raise exception 'BOX_HELD';
  end if;

  -- Esterilización: solo se registra al salir de "en proceso"; si no, debe haber una vigente.
  if p_to.kind in ('sterile_central', 'sterile_or') then
    if v_from_kind = 'processing' then
      select sterile_shelf_life_days into v_shelf from public.centers where id = p_inst.center_id;
      v_sterilized := v_now;
      v_expires := v_now + make_interval(days => v_shelf);
    elsif not (v_sterilized is not null and v_expires is not null and v_expires > v_now) then
      raise exception 'NOT_STERILIZED';
    end if;
  elsif p_to.kind in ('dirty', 'washing', 'assembly', 'processing', 'out_of_service') then
    v_sterilized := null;
    v_expires := null;
  end if;

  -- Prioridad (reproceso urgente).
  if p_to.kind in ('sterile_central', 'sterile_or', 'or_room', 'out_of_service', 'external_out') then
    v_urgent := false; v_urgent_at := null; v_urgent_by := null; v_urgent_by_name := null; v_urgent_reason := null;
  elsif p_to.kind = 'dirty' then
    v_urgent := coalesce(p_urgent, false);
  elsif p_urgent is not null then
    v_urgent := p_urgent;
  end if;
  if v_urgent and (p_urgent is true) then
    v_urgent_at := v_now; v_urgent_by := p_op; v_urgent_by_name := p_op_name;
    v_urgent_reason := nullif(left(btrim(coalesce(p_notes, '')), 300), '');
  elsif not v_urgent then
    v_urgent_at := null; v_urgent_by := null; v_urgent_by_name := null; v_urgent_reason := null;
  end if;

  insert into public.movements (
    id, center_id, instrument_id, action, from_location_id, to_location_id, machine_id, cycle_id,
    operator_id, operator_name, is_urgent, out_of_sequence, notes, corrects_movement_id, prev_state, created_at
  ) values (
    v_id, p_inst.center_id, p_inst.id, p_action, p_from, p_to.id, p_machine, p_cycle,
    p_op, p_op_name, v_urgent, p_out_of_seq, nullif(left(btrim(coalesce(p_notes, '')), 500), ''), p_corrects,
    jsonb_build_object(
      'status', p_inst.status, 'sterilized_at', p_inst.sterilized_at, 'expires_at', p_inst.expires_at,
      'is_urgent', p_inst.is_urgent, 'urgent_set_at', p_inst.urgent_set_at, 'urgent_set_by', p_inst.urgent_set_by,
      'urgent_set_by_name', p_inst.urgent_set_by_name, 'urgent_reason', p_inst.urgent_reason,
      'held_incident_id', p_inst.held_incident_id, 'held_at', p_inst.held_at
    ),
    v_now
  );

  update public.instruments set
    current_location_id = p_to.id,
    status = private.derive_status(p_to.kind, v_sterilized, v_expires),
    sterilized_at = v_sterilized,
    expires_at = v_expires,
    is_urgent = v_urgent,
    urgent_set_at = v_urgent_at,
    urgent_set_by = v_urgent_by,
    urgent_set_by_name = v_urgent_by_name,
    urgent_reason = v_urgent_reason,
    -- Reprocesar (o sacar de servicio / devolver) cumple el objetivo de la retención: se levanta sola.
    held_incident_id = case when p_to.kind in ('dirty', 'washing', 'assembly', 'processing', 'out_of_service', 'external_out')
                            then null else p_inst.held_incident_id end,
    held_at = case when p_to.kind in ('dirty', 'washing', 'assembly', 'processing', 'out_of_service', 'external_out')
                   then null else p_inst.held_at end,
    last_updated_by = p_op,
    last_updated_by_name = p_op_name,
    updated_at = v_now
  where id = p_inst.id;

  return v_id;
end $$;


-- ----------------------------------------- correct_movement (restaura retención)
-- Igual que antes; además restaura la retención que tenía la caja antes del movimiento corregido.

create or replace function public.correct_movement(p_movement uuid, p_location uuid, p_reason text, p_urgent boolean default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_m public.movements; v_inst public.instruments; v_to public.locations; v_prev jsonb;
begin
  v_me := private.require_active();
  if p_reason is null or length(btrim(p_reason)) < 3 then raise exception 'REASON_REQUIRED'; end if;

  select * into v_m from public.movements where id = p_movement and center_id = v_me.center_id;
  if not found then raise exception 'MOVEMENT_NOT_FOUND'; end if;
  if v_m.action <> 'move' then raise exception 'NOT_CORRECTABLE'; end if;

  select * into v_inst from public.instruments where id = v_m.instrument_id for update;
  if exists (select 1 from public.movements x
              where x.instrument_id = v_m.instrument_id and (x.created_at, x.id) > (v_m.created_at, v_m.id)) then
    raise exception 'NOT_LATEST';
  end if;
  if exists (select 1 from public.movements x where x.corrects_movement_id = v_m.id) then
    raise exception 'ALREADY_CORRECTED';
  end if;
  if v_me.role not in ('admin', 'esterilizacion')
     and not (v_m.operator_id = v_me.id and v_m.created_at > now() - interval '30 minutes') then
    raise exception 'FORBIDDEN';
  end if;

  select * into v_to from public.locations where id = p_location and center_id = v_me.center_id and is_active;
  if not found then raise exception 'LOCATION_NOT_FOUND'; end if;
  if v_to.id = v_m.to_location_id then raise exception 'SAME_LOCATION'; end if;
  if not private.role_can_move_to(v_me.role, v_to.kind) then raise exception 'FORBIDDEN_DESTINATION'; end if;

  -- 1) volver la caja al estado previo al movimiento equivocado
  v_prev := v_m.prev_state;
  update public.instruments set
    current_location_id = v_m.from_location_id,
    status = (v_prev ->> 'status')::public.instrument_status,
    sterilized_at = (v_prev ->> 'sterilized_at')::timestamptz,
    expires_at = (v_prev ->> 'expires_at')::timestamptz,
    is_urgent = (v_prev ->> 'is_urgent')::boolean,
    urgent_set_at = (v_prev ->> 'urgent_set_at')::timestamptz,
    urgent_set_by = (v_prev ->> 'urgent_set_by')::uuid,
    urgent_set_by_name = v_prev ->> 'urgent_set_by_name',
    urgent_reason = v_prev ->> 'urgent_reason',
    held_incident_id = (v_prev ->> 'held_incident_id')::uuid,
    held_at = (v_prev ->> 'held_at')::timestamptz
  where id = v_inst.id
  returning * into v_inst;

  -- 2) aplicar el movimiento correcto; el historial muestra "lugar equivocado → lugar correcto"
  return private.do_move(v_inst, v_to, v_m.to_location_id, 'correction', p_urgent, p_reason,
                         v_me.id, v_me.full_name, null, null, false, v_m.id);
end $$;


-- ------------------------------------------------------ finish_cycle (núcleo) --
-- La lógica de cierre de ciclo pasa a una función privada reutilizable (sin cambios de comportamiento).

create function private.finish_cycle_core(p_me public.profiles, p_cycle uuid, p_success boolean, p_notes text)
returns uuid   -- id del equipo
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_cycle public.machine_cycles; v_machine public.machines; v_stage public.location_kind;
  v_dest_kind public.location_kind; v_dest public.locations; v_item record; v_inst public.instruments;
  v_urgent boolean;
begin
  v_me := p_me;
  select * into v_cycle from public.machine_cycles where id = p_cycle and center_id = v_me.center_id for update;
  if not found then raise exception 'CYCLE_NOT_FOUND'; end if;
  if v_cycle.status <> 'running' then raise exception 'CYCLE_NOT_RUNNING'; end if;
  select * into v_machine from public.machines where id = v_cycle.machine_id for update;
  v_stage := private.machine_stage(v_machine.type);

  -- Destino al terminar: lavado ok → armado; proceso ok → estéril; proceso fallido → armado + urgente.
  v_dest_kind := case
    when v_stage = 'washing' and p_success then 'assembly'
    when v_stage = 'processing' and p_success then 'sterile_central'
    when v_stage = 'processing' and not p_success then 'assembly'
    else null end;
  v_urgent := case when v_stage = 'processing' and not p_success then true else null end;
  if v_dest_kind is not null then
    select * into v_dest from public.locations
     where center_id = v_me.center_id and kind = v_dest_kind and is_active order by sort_order limit 1;
    if not found then raise exception 'LOCATION_NOT_FOUND'; end if;
  end if;

  for v_item in select instrument_id from public.machine_cycle_items where cycle_id = p_cycle and active loop
    select * into v_inst from public.instruments where id = v_item.instrument_id for update;
    if v_dest_kind is null then   -- se queda donde está (p. ej. lavado fallido)
      select * into v_dest from public.locations where id = v_inst.current_location_id;
    end if;
    perform private.do_move(
      v_inst, v_dest,
      v_inst.current_location_id, 'machine_unload', v_urgent,
      case when p_success then p_notes else coalesce(nullif(btrim(coalesce(p_notes, '')), ''), 'Ciclo fallido: reprocesar') end,
      v_me.id, v_me.full_name, v_machine.id, p_cycle, false
    );
  end loop;

  update public.machine_cycle_items set active = false where cycle_id = p_cycle and active;
  update public.machine_cycles set
    status = case when p_success then 'completed' else 'failed' end::public.cycle_status,
    ended_at = now(), ended_by = v_me.id, ended_by_name = v_me.full_name,
    notes = coalesce(nullif(left(btrim(coalesce(p_notes, '')), 500), ''), notes)
  where id = p_cycle;
  update public.machines set status = 'available' where id = v_machine.id;
  return v_machine.id;
end $$;

revoke all on function private.finish_cycle_core(public.profiles, uuid, boolean, text) from public, anon, authenticated;


-- ----------------------------------------------------------- finish_cycle ----
-- Igual que antes, más: un ciclo marcado como FALLIDO abre un incidente y bloquea el equipo
-- hasta que esterilización lo evalúe (resolve_incident).
create or replace function public.finish_cycle(p_cycle uuid, p_success boolean, p_notes text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me public.profiles; v_machine uuid; v_desc text;
begin
  v_me := private.require_staff();
  v_machine := private.finish_cycle_core(v_me, p_cycle, p_success, p_notes);
  if not p_success then
    v_desc := btrim(coalesce(p_notes, ''));
    insert into public.machine_incidents (center_id, machine_id, cycle_id, kind, description, opened_by, opened_by_name)
    values (v_me.center_id, v_machine, p_cycle, 'cycle_failure',
            case when char_length(v_desc) >= 3 then left(v_desc, 500) else 'Ciclo marcado como fallido' end,
            v_me.id, v_me.full_name);
  end if;
end $$;

-- ------------------------------------------------------ foto de una caja ----
create function private.instrument_snapshot(p_inst public.instruments) returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object(
    'status', p_inst.status, 'sterilized_at', p_inst.sterilized_at, 'expires_at', p_inst.expires_at,
    'is_urgent', p_inst.is_urgent, 'urgent_set_at', p_inst.urgent_set_at, 'urgent_set_by', p_inst.urgent_set_by,
    'urgent_set_by_name', p_inst.urgent_set_by_name, 'urgent_reason', p_inst.urgent_reason,
    'held_incident_id', p_inst.held_incident_id, 'held_at', p_inst.held_at
  )
$$;
revoke all on function private.instrument_snapshot(public.instruments) from public, anon, authenticated;

-- ------------------------------------------------------------ open_incident ---
-- Abre un incidente y bloquea el equipo.
--  * Si el equipo tiene un ciclo en curso, queda invalidado: sus cajas vuelven a armado como urgentes.
--  * Si se indica un ciclo ya terminado y p_hold_boxes es verdadero, se RETIENEN las cajas de ese ciclo que
--    siguen en central estéril, bodega estéril de pabellón o pabellón (y cuyo último ciclo fue ese).
create function public.open_incident(
  p_machine uuid,
  p_kind public.incident_kind,
  p_description text,
  p_cycle uuid default null,
  p_hold_boxes boolean default true
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_machine public.machines; v_desc text; v_cycle public.machine_cycles;
  v_running uuid; v_id uuid := gen_random_uuid(); v_held integer := 0; v_inst public.instruments;
begin
  v_me := private.require_staff();
  v_desc := btrim(coalesce(p_description, ''));
  if char_length(v_desc) not between 3 and 500 then raise exception 'INVALID_DESCRIPTION'; end if;

  select * into v_machine from public.machines where id = p_machine and center_id = v_me.center_id for update;
  if not found then raise exception 'MACHINE_NOT_FOUND'; end if;
  if exists (select 1 from public.machine_incidents where machine_id = p_machine and status = 'open') then
    raise exception 'INCIDENT_ALREADY_OPEN';
  end if;
  if p_cycle is not null then
    select * into v_cycle from public.machine_cycles
     where id = p_cycle and machine_id = p_machine and center_id = v_me.center_id;
    if not found then raise exception 'CYCLE_NOT_FOUND'; end if;
  end if;

  -- Un ciclo en curso en un equipo con incidente no es válido: se anula como fallido.
  select id into v_running from public.machine_cycles where machine_id = p_machine and status = 'running' for update;
  if v_running is not null then
    perform private.finish_cycle_core(v_me, v_running, false, left('Incidente: ' || v_desc, 500));
    if p_cycle is null then p_cycle := v_running; end if;
  end if;

  insert into public.machine_incidents (id, center_id, machine_id, cycle_id, kind, description, opened_by, opened_by_name)
  values (v_id, v_me.center_id, p_machine, p_cycle, p_kind, v_desc, v_me.id, v_me.full_name);

  if p_hold_boxes and p_cycle is not null and p_cycle is distinct from v_running then
    for v_inst in
      select i.* from public.instruments i
       where i.center_id = v_me.center_id
         and i.held_incident_id is null
         and exists (select 1 from public.machine_cycle_items it where it.cycle_id = p_cycle and it.instrument_id = i.id)
         and exists (select 1 from public.locations l
                      where l.id = i.current_location_id and l.kind in ('sterile_central', 'sterile_or', 'or_room'))
         and not exists (select 1 from public.machine_cycle_items it2
                           join public.machine_cycles c2 on c2.id = it2.cycle_id
                          where it2.instrument_id = i.id and c2.status <> 'aborted' and c2.started_at > v_cycle.started_at)
       order by i.id
       for update of i
    loop
      insert into public.movements (
        center_id, instrument_id, action, from_location_id, to_location_id, machine_id, cycle_id,
        operator_id, operator_name, is_urgent, notes, prev_state
      ) values (
        v_me.center_id, v_inst.id, 'hold', v_inst.current_location_id, v_inst.current_location_id, p_machine, p_cycle,
        v_me.id, v_me.full_name, v_inst.is_urgent,
        left('Retenida por incidente en ' || v_machine.name || ': ' || v_desc, 500),
        private.instrument_snapshot(v_inst)
      );
      update public.instruments set
        held_incident_id = v_id, held_at = clock_timestamp(),
        last_updated_by = v_me.id, last_updated_by_name = v_me.full_name, updated_at = clock_timestamp()
      where id = v_inst.id;
      v_held := v_held + 1;
    end loop;
    update public.machine_incidents set held_count = v_held where id = v_id;
  end if;

  return v_id;
end $$;

-- --------------------------------------------------------- release_held_box --
-- Evalúa una caja retenida: reprocesar (vuelve a armado, o a área sucia si ya estaba en pabellón, como urgente)
-- o liberarla sin reprocesar (exige justificación). Queda en el historial de la caja.
create function public.release_held_box(p_instrument text, p_reprocess boolean, p_notes text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_inst public.instruments; v_note text; v_kind public.location_kind; v_to public.locations;
begin
  v_me := private.require_staff();
  select * into v_inst from public.instruments
   where id = upper(btrim(p_instrument)) and center_id = v_me.center_id for update;
  if not found then raise exception 'INSTRUMENT_NOT_FOUND'; end if;
  if v_inst.held_incident_id is null then raise exception 'NOT_HELD'; end if;
  v_note := nullif(left(btrim(coalesce(p_notes, '')), 500), '');
  select kind into v_kind from public.locations where id = v_inst.current_location_id;

  if coalesce(p_reprocess, false) then
    select * into v_to from public.locations
     where center_id = v_me.center_id and is_active
       and kind = (case when v_kind = 'or_room' then 'dirty' else 'assembly' end)::public.location_kind
     order by sort_order limit 1;
    if not found then raise exception 'LOCATION_NOT_FOUND'; end if;
    perform private.do_move(v_inst, v_to, v_inst.current_location_id, 'hold_release', true,
                            coalesce(v_note, 'Retención levantada: reprocesar'),
                            v_me.id, v_me.full_name, null, null, false);
  else
    if v_note is null or char_length(v_note) < 3 then raise exception 'REASON_REQUIRED'; end if;
    insert into public.movements (
      center_id, instrument_id, action, from_location_id, to_location_id,
      operator_id, operator_name, is_urgent, notes, prev_state
    ) values (
      v_me.center_id, v_inst.id, 'hold_release', v_inst.current_location_id, v_inst.current_location_id,
      v_me.id, v_me.full_name, v_inst.is_urgent, 'Liberada sin reprocesar: ' || v_note,
      private.instrument_snapshot(v_inst)
    );
    update public.instruments set
      held_incident_id = null, held_at = null,
      last_updated_by = v_me.id, last_updated_by_name = v_me.full_name, updated_at = clock_timestamp()
    where id = v_inst.id;
  end if;
end $$;

-- ---------------------------------------------------------- resolve_incident --
-- Cierra el incidente con la evaluación de esterilización. Exige que no queden cajas retenidas.
create function public.resolve_incident(p_incident uuid, p_outcome public.incident_outcome, p_notes text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me public.profiles; v_inc public.machine_incidents; v_note text;
begin
  v_me := private.require_staff();
  select * into v_inc from public.machine_incidents where id = p_incident and center_id = v_me.center_id for update;
  if not found then raise exception 'INCIDENT_NOT_FOUND'; end if;
  if v_inc.status <> 'open' then raise exception 'INCIDENT_NOT_OPEN'; end if;
  v_note := btrim(coalesce(p_notes, ''));
  if char_length(v_note) < 3 then raise exception 'REASON_REQUIRED'; end if;
  if p_outcome is null then raise exception 'OUTCOME_REQUIRED'; end if;
  if exists (select 1 from public.instruments where held_incident_id = p_incident) then
    raise exception 'HELD_BOXES_PENDING';
  end if;

  update public.machine_incidents set
    status = 'resolved', resolved_at = now(), resolved_by = v_me.id, resolved_by_name = v_me.full_name,
    outcome = p_outcome, resolution_notes = left(v_note, 500)
  where id = p_incident;

  -- Ya cerrado el incidente, el equipo toma el estado que decidió la evaluación.
  update public.machines set status = case p_outcome
      when 'operational' then 'available' when 'maintenance' then 'maintenance' else 'out_of_service' end::public.machine_status
   where id = v_inc.machine_id;
end $$;

-- ------------------------------------------------------------------ permisos --
revoke all on function public.open_incident(uuid, public.incident_kind, text, uuid, boolean) from public, anon;
grant execute on function public.open_incident(uuid, public.incident_kind, text, uuid, boolean) to authenticated;
revoke all on function public.release_held_box(text, boolean, text) from public, anon;
grant execute on function public.release_held_box(text, boolean, text) to authenticated;
revoke all on function public.resolve_incident(uuid, public.incident_outcome, text) from public, anon;
grant execute on function public.resolve_incident(uuid, public.incident_outcome, text) to authenticated;
