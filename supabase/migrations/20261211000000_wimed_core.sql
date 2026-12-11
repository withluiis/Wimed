-- =============================================================================
-- WIMED web · esquema base v1 (trazabilidad de cajas de instrumental quirúrgico)
--
-- Principios (ver "WIMED — Arquitectura Base de Datos Versión MVP"):
--   · La base de datos manda: reglas, permisos y transiciones viven aquí.
--   · Historial inmutable: `movements` no se puede editar ni borrar. Los errores
--     se corrigen con un movimiento de tipo `correction` (queda todo auditado).
--   · Multi-centro: todas las tablas llevan `center_id` y RLS lo filtra.
--   · Sin datos de pacientes: este sistema NO almacena información de pacientes.
--
-- Escrituras: los clientes NO escriben directo en instruments / movements /
-- ciclos / lotes; solo mediante funciones RPC (security definer) que validan
-- rol, centro y secuencia. Lecturas: solo filas del propio centro (RLS).
-- =============================================================================

create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- tipos ------
create type public.app_role as enum ('admin', 'esterilizacion', 'enfermeria', 'tecnico', 'pabellon');
create type public.profile_status as enum ('pending', 'active', 'disabled');
create type public.location_kind as enum (
  'dirty',            -- recepción de material (área sucia)
  'washing',          -- área de lavado
  'assembly',         -- área de armado
  'processing',       -- en proceso (autoclaves / peróxido)
  'sterile_central',  -- disponible en central de esterilización
  'sterile_or',       -- disponible en área estéril de pabellón
  'or_room',          -- pabellón (1..8)
  'out_of_service',   -- detenida / fuera de servicio
  'external_out'      -- devuelta al proveedor
);
create type public.instrument_status as enum (
  'dirty', 'washing', 'assembling', 'processing', 'sterile', 'in_use', 'review', 'out_of_service', 'returned'
);
create type public.machine_type as enum ('autoclave', 'washer', 'peroxide', 'ultrasound', 'other');
create type public.machine_status as enum ('available', 'in_use', 'maintenance', 'out_of_service');
create type public.cycle_status as enum ('running', 'completed', 'failed', 'aborted');
create type public.movement_action as enum (
  'created', 'intake', 'move', 'correction', 'machine_load', 'machine_unload',
  'urgent_on', 'urgent_off', 'return_to_provider'
);

-- --------------------------------------------------------------- tablas ------
create table public.centers (
  id text primary key check (id ~ '^[A-Z0-9_]{3,40}$'),
  name text not null check (length(btrim(name)) between 2 and 120),
  sterile_shelf_life_days integer not null default 30 check (sterile_shelf_life_days between 1 and 365),
  signup_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  center_id text not null references public.centers (id),
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  email text not null,
  role public.app_role not null default 'tecnico',
  requested_role public.app_role,
  status public.profile_status not null default 'pending',
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create index profiles_center_idx on public.profiles (center_id, status);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  center_id text not null references public.centers (id),
  code text not null check (code ~ '^[A-Z0-9_]{2,30}$'),
  name text not null check (length(btrim(name)) between 2 and 80),
  kind public.location_kind not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  unique (center_id, code)
);

create table public.machines (
  id uuid primary key default gen_random_uuid(),
  center_id text not null references public.centers (id),
  name text not null check (length(btrim(name)) between 2 and 80),
  type public.machine_type not null,
  status public.machine_status not null default 'available',
  notes text check (length(notes) <= 500),
  created_at timestamptz not null default now(),
  unique (center_id, name)
);

create table public.providers (
  id uuid primary key default gen_random_uuid(),
  center_id text not null references public.centers (id),
  name text not null check (length(btrim(name)) between 2 and 120),
  code text not null check (code ~ '^[A-Z0-9]{2,8}$'),
  tax_id text check (length(tax_id) <= 20),
  contact_name text check (length(contact_name) <= 120),
  phone text check (length(phone) <= 40),
  email text check (length(email) <= 160),
  notes text check (length(notes) <= 500),
  is_active boolean not null default true,
  next_seq integer not null default 1,
  created_at timestamptz not null default now(),
  unique (center_id, code),
  unique (center_id, name)
);

create table public.loan_batches (
  id uuid primary key default gen_random_uuid(),
  center_id text not null references public.centers (id),
  provider_id uuid not null references public.providers (id),
  reference text check (length(reference) <= 80),          -- guía de despacho / N° de orden
  expected_return_on date,
  notes text check (length(notes) <= 500),
  received_by uuid,
  received_by_name text not null,
  received_at timestamptz not null default now()
);
create index loan_batches_provider_idx on public.loan_batches (provider_id, received_at desc);

create table public.instruments (
  id text primary key check (id = upper(id) and id ~ '^[A-Z0-9][A-Z0-9_.-]{1,39}$'),  -- = contenido del QR
  center_id text not null references public.centers (id),
  name text not null check (length(btrim(name)) between 2 and 160),
  specialty text check (length(specialty) <= 80),
  ownership text not null default 'own' check (ownership in ('own', 'external')),
  provider_id uuid references public.providers (id),
  loan_batch_id uuid references public.loan_batches (id),
  status public.instrument_status not null default 'review',
  current_location_id uuid references public.locations (id),
  pieces_expected integer not null default 0 check (pieces_expected >= 0),
  pieces_actual integer not null default 0 check (pieces_actual >= 0),
  is_operational boolean not null default true,
  sterilized_at timestamptz,
  expires_at timestamptz,
  is_urgent boolean not null default false,
  urgent_set_at timestamptz,
  urgent_set_by uuid,
  urgent_set_by_name text,
  urgent_reason text check (length(urgent_reason) <= 300),
  notes text check (length(notes) <= 500),
  last_updated_by uuid,
  last_updated_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint external_requires_provider check (ownership = 'own' or provider_id is not null)
);
create index instruments_location_idx on public.instruments (center_id, current_location_id);
create index instruments_urgent_idx on public.instruments (center_id) where is_urgent;
create index instruments_provider_idx on public.instruments (provider_id) where provider_id is not null;

create table public.machine_cycles (
  id uuid primary key default gen_random_uuid(),
  center_id text not null references public.centers (id),
  machine_id uuid not null references public.machines (id),
  status public.cycle_status not null default 'running',
  program text check (length(program) <= 80),
  notes text check (length(notes) <= 500),
  started_at timestamptz not null default now(),
  started_by uuid,
  started_by_name text not null,
  ended_at timestamptz,
  ended_by uuid,
  ended_by_name text
);
create unique index one_running_cycle_per_machine on public.machine_cycles (machine_id) where status = 'running';

create table public.machine_cycle_items (
  cycle_id uuid not null references public.machine_cycles (id) on delete cascade,
  instrument_id text not null references public.instruments (id),
  center_id text not null references public.centers (id),
  active boolean not null default true,
  added_at timestamptz not null default now(),
  primary key (cycle_id, instrument_id)
);
create unique index instrument_in_one_active_cycle on public.machine_cycle_items (instrument_id) where active;

create table public.movements (
  id uuid primary key default gen_random_uuid(),
  center_id text not null references public.centers (id),
  instrument_id text not null references public.instruments (id),
  action public.movement_action not null,
  from_location_id uuid references public.locations (id),
  to_location_id uuid references public.locations (id),
  machine_id uuid references public.machines (id),
  cycle_id uuid references public.machine_cycles (id),
  operator_id uuid,                                  -- sin FK: el historial sobrevive si se borra el usuario
  operator_name text not null,
  is_urgent boolean not null default false,
  out_of_sequence boolean not null default false,
  notes text check (length(notes) <= 500),
  corrects_movement_id uuid references public.movements (id),
  prev_state jsonb,                                  -- estado de la caja antes del movimiento (para corregir)
  created_at timestamptz not null default clock_timestamp()
);
create index movements_instrument_idx on public.movements (instrument_id, created_at desc);
create index movements_center_idx on public.movements (center_id, created_at desc);
create index movements_operator_idx on public.movements (operator_id);
create unique index movements_one_correction on public.movements (corrects_movement_id) where corrects_movement_id is not null;

create table public.audit_log (
  id bigint generated always as identity primary key,
  center_id text,
  actor_id uuid,
  actor_name text,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_center_idx on public.audit_log (center_id, created_at desc);

-- ------------------------------------------------------ helpers (private) ----
create function private.my_center() returns text
language sql stable security definer set search_path = ''
as $$ select center_id from public.profiles where id = auth.uid() and status = 'active' $$;

create function private.my_role() returns public.app_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = auth.uid() and status = 'active' $$;

grant execute on function private.my_center(), private.my_role() to authenticated;

create function private.require_active() returns public.profiles
language plpgsql stable security definer set search_path = ''
as $$
declare v public.profiles;
begin
  select * into v from public.profiles where id = auth.uid() and status = 'active';
  if not found then raise exception 'NOT_ACTIVE' using errcode = '42501'; end if;
  return v;
end $$;

create function private.require_staff() returns public.profiles   -- admin o esterilización
language plpgsql stable security definer set search_path = ''
as $$
declare v public.profiles;
begin
  v := private.require_active();
  if v.role not in ('admin', 'esterilizacion') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return v;
end $$;

-- Quién puede dejar cajas en qué tipo de lugar (a validar con el centro piloto).
create function private.role_can_move_to(r public.app_role, k public.location_kind) returns boolean
language sql immutable
as $$ select case when r in ('admin', 'esterilizacion') then true else k in ('or_room', 'dirty', 'sterile_or') end $$;

-- Flujo esperado. Saltarse una etapa exige confirmación explícita y queda marcado.
create function private.transition_ok(f public.location_kind, t public.location_kind) returns boolean
language sql immutable
as $$
  select (f::text || '>' || t::text) = any (array[
    'or_room>or_room', 'or_room>dirty', 'or_room>sterile_or', 'or_room>sterile_central', 'or_room>out_of_service',
    'dirty>washing', 'dirty>out_of_service',
    'washing>assembly', 'washing>dirty', 'washing>out_of_service',
    'assembly>processing', 'assembly>washing', 'assembly>out_of_service',
    'processing>sterile_central', 'processing>sterile_or', 'processing>assembly', 'processing>out_of_service',
    'sterile_central>sterile_or', 'sterile_central>or_room', 'sterile_central>dirty', 'sterile_central>assembly', 'sterile_central>out_of_service',
    'sterile_or>or_room', 'sterile_or>sterile_central', 'sterile_or>dirty', 'sterile_or>assembly', 'sterile_or>out_of_service',
    'out_of_service>dirty', 'out_of_service>washing', 'out_of_service>assembly'
  ])
$$;

create function private.derive_status(k public.location_kind, st timestamptz, ex timestamptz) returns public.instrument_status
language sql stable
as $$
  select (case k
    when 'dirty' then 'dirty'
    when 'washing' then 'washing'
    when 'assembly' then 'assembling'
    when 'processing' then 'processing'
    when 'sterile_central' then case when st is not null and ex > clock_timestamp() then 'sterile' else 'review' end
    when 'sterile_or' then case when st is not null and ex > clock_timestamp() then 'sterile' else 'review' end
    when 'or_room' then 'in_use'
    when 'out_of_service' then 'out_of_service'
    when 'external_out' then 'returned'
  end)::public.instrument_status
$$;

-- Etapa que cubre cada tipo de equipo (null = no mueve la caja de lugar).
create function private.machine_stage(t public.machine_type) returns public.location_kind
language sql immutable
as $$ select case t when 'washer' then 'washing' when 'ultrasound' then 'washing'
                    when 'autoclave' then 'processing' when 'peroxide' then 'processing' end::public.location_kind $$;

-- Núcleo único de movimiento: actualiza la caja y escribe el historial.
-- No valida permisos (lo hace quien lo llama).
create function private.do_move(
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
      'urgent_set_by_name', p_inst.urgent_set_by_name, 'urgent_reason', p_inst.urgent_reason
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
    last_updated_by = p_op,
    last_updated_by_name = p_op_name,
    updated_at = v_now
  where id = p_inst.id;

  return v_id;
end $$;

-- ------------------------------------------------- triggers de integridad ----
create function private.block_mutation() returns trigger
language plpgsql
as $$ begin raise exception 'IMMUTABLE_HISTORY: % en % no está permitido', tg_op, tg_table_name; end $$;

create trigger movements_immutable before update or delete on public.movements
  for each row execute function private.block_mutation();

create function private.protect_instrument_id() returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id then raise exception 'INSTRUMENT_ID_IMMUTABLE'; end if;
  if new.center_id <> old.center_id then raise exception 'CENTER_IMMUTABLE'; end if;
  return new;
end $$;
create trigger instruments_protect before update on public.instruments
  for each row execute function private.protect_instrument_id();
create trigger instruments_no_delete before delete on public.instruments
  for each row execute function private.block_mutation();

create function private.audit_row() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_name text;
  v_details jsonb;
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  if v_actor is not null then
    select full_name into v_name from public.profiles where id = v_actor;
  end if;
  if tg_op = 'INSERT' then
    v_details := v_row;
  elsif tg_op = 'DELETE' then
    v_details := v_row;
  else
    select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) into v_details
    from jsonb_each(to_jsonb(new)) n
    where to_jsonb(old) -> n.key is distinct from n.value;
    if v_details = '{}'::jsonb then return new; end if;
  end if;
  insert into public.audit_log (center_id, actor_id, actor_name, action, entity, entity_id, details)
  values (v_row ->> 'center_id', v_actor, v_name, lower(tg_op), tg_table_name, v_row ->> 'id', v_details);
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger audit_profiles after insert or update or delete on public.profiles for each row execute function private.audit_row();
create trigger audit_machines after insert or update or delete on public.machines for each row execute function private.audit_row();
create trigger audit_providers after insert or update or delete on public.providers for each row execute function private.audit_row();
create trigger audit_locations after insert or update or delete on public.locations for each row execute function private.audit_row();

-- Alta de usuario: siempre queda PENDIENTE; el rol solicitado no da ningún privilegio.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_center text;
  v_req public.app_role;
  v_name text;
begin
  v_name := left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)), 120);
  if length(v_name) < 2 then v_name := 'Usuario'; end if;

  select id into v_center from public.centers where id = new.raw_user_meta_data ->> 'center_id' and signup_open;
  if v_center is null then
    select id into v_center from public.centers where signup_open order by created_at limit 1;
  end if;
  if v_center is null then raise exception 'NO_CENTER'; end if;

  begin
    v_req := (new.raw_user_meta_data ->> 'requested_role')::public.app_role;
  exception when others then
    v_req := null;
  end;
  if v_req is null or v_req = 'admin' then v_req := 'tecnico'; end if;

  insert into public.profiles (id, center_id, full_name, email, role, requested_role, status)
  values (new.id, v_center, v_name, new.email, v_req, v_req, 'pending');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ------------------------------------------------------------ vistas ---------
create view public.instrument_overview with (security_invoker = true) as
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
  (select it.cycle_id from public.machine_cycle_items it where it.instrument_id = i.id and it.active limit 1) as in_cycle_id
from public.instruments i
left join public.locations l on l.id = i.current_location_id
left join public.providers p on p.id = i.provider_id;

create view public.movement_history with (security_invoker = true) as
select
  m.id, m.center_id, m.instrument_id, i.name as instrument_name, m.action,
  m.from_location_id, fl.name as from_location_name,
  m.to_location_id, tl.name as to_location_name, tl.kind as to_location_kind,
  m.machine_id, mc.name as machine_name, m.cycle_id,
  m.operator_id, m.operator_name, m.is_urgent, m.out_of_sequence, m.notes,
  m.corrects_movement_id,
  exists (select 1 from public.movements c where c.corrects_movement_id = m.id) as was_corrected,
  m.created_at
from public.movements m
join public.instruments i on i.id = m.instrument_id
left join public.locations fl on fl.id = m.from_location_id
left join public.locations tl on tl.id = m.to_location_id
left join public.machines mc on mc.id = m.machine_id;

create view public.machine_overview with (security_invoker = true) as
select
  m.id, m.center_id, m.name, m.type, m.status, m.notes,
  c.id as cycle_id, c.started_at as cycle_started_at, c.started_by_name as cycle_started_by, c.program as cycle_program,
  (select count(*) from public.machine_cycle_items it where it.cycle_id = c.id and it.active) as items_count
from public.machines m
left join public.machine_cycles c on c.machine_id = m.id and c.status = 'running';

create view public.location_counts with (security_invoker = true) as
select l.id as location_id, l.center_id, l.code, l.name, l.kind, l.sort_order,
       count(i.id) as total,
       count(i.id) filter (where i.is_urgent) as urgent
from public.locations l
left join public.instruments i on i.current_location_id = l.id
where l.is_active
group by l.id;

-- ------------------------------------------------------------ RLS ------------
alter table public.centers enable row level security;
alter table public.profiles enable row level security;
alter table public.locations enable row level security;
alter table public.machines enable row level security;
alter table public.providers enable row level security;
alter table public.loan_batches enable row level security;
alter table public.instruments enable row level security;
alter table public.machine_cycles enable row level security;
alter table public.machine_cycle_items enable row level security;
alter table public.movements enable row level security;
alter table public.audit_log enable row level security;

create policy centers_select on public.centers for select to authenticated
  using (id = (select private.my_center()));
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or center_id = (select private.my_center()));
create policy locations_select on public.locations for select to authenticated
  using (center_id = (select private.my_center()));
create policy machines_select on public.machines for select to authenticated
  using (center_id = (select private.my_center()));
create policy providers_select on public.providers for select to authenticated
  using (center_id = (select private.my_center()));
create policy loan_batches_select on public.loan_batches for select to authenticated
  using (center_id = (select private.my_center()));
create policy instruments_select on public.instruments for select to authenticated
  using (center_id = (select private.my_center()));
create policy cycles_select on public.machine_cycles for select to authenticated
  using (center_id = (select private.my_center()));
create policy cycle_items_select on public.machine_cycle_items for select to authenticated
  using (center_id = (select private.my_center()));
create policy movements_select on public.movements for select to authenticated
  using (center_id = (select private.my_center()));
create policy audit_select on public.audit_log for select to authenticated
  using (center_id = (select private.my_center()) and (select private.my_role()) = 'admin');

-- Equipos y proveedores: altas/ediciones directas solo para admin y esterilización.
create policy machines_insert on public.machines for insert to authenticated
  with check (center_id = (select private.my_center()) and (select private.my_role()) in ('admin', 'esterilizacion'));
create policy machines_update on public.machines for update to authenticated
  using (center_id = (select private.my_center()) and (select private.my_role()) in ('admin', 'esterilizacion'))
  with check (center_id = (select private.my_center()));
create policy providers_insert on public.providers for insert to authenticated
  with check (center_id = (select private.my_center()) and (select private.my_role()) in ('admin', 'esterilizacion'));
create policy providers_update on public.providers for update to authenticated
  using (center_id = (select private.my_center()) and (select private.my_role()) in ('admin', 'esterilizacion'))
  with check (center_id = (select private.my_center()));

-- ------------------------------------------------------------ RPC ------------

-- Administración de usuarios ---------------------------------------------------
create function public.admin_list_users()
returns table (id uuid, email text, full_name text, role public.app_role, requested_role public.app_role,
               status public.profile_status, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare v_me public.profiles;
begin
  v_me := private.require_active();
  if v_me.role <> 'admin' then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return query
    select p.id, p.email, p.full_name, p.role, p.requested_role, p.status, p.created_at
    from public.profiles p where p.center_id = v_me.center_id
    order by (p.status = 'pending') desc, p.created_at desc;
end $$;

create function public.approve_user(p_user uuid, p_role public.app_role, p_status public.profile_status default 'active')
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me public.profiles;
begin
  v_me := private.require_active();
  if v_me.role <> 'admin' then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_user = v_me.id and (p_role <> 'admin' or p_status <> 'active') then
    raise exception 'CANNOT_CHANGE_SELF';
  end if;
  update public.profiles
     set role = p_role, status = p_status,
         approved_by = case when p_status = 'active' then v_me.id else approved_by end,
         approved_at = case when p_status = 'active' then now() else approved_at end
   where id = p_user and center_id = v_me.center_id;
  if not found then raise exception 'USER_NOT_FOUND'; end if;
end $$;

-- Inventario ---------------------------------------------------------------------
create function public.next_instrument_id(p_prefix text)
returns text
language plpgsql stable set search_path = ''
as $$
declare v_prefix text := upper(btrim(p_prefix)); v_next bigint;
begin
  if v_prefix !~ '^[A-Z0-9-]{1,12}$' then raise exception 'INVALID_PREFIX'; end if;
  select coalesce(max(substring(id from '(\d{1,9})$')::bigint), 0) + 1 into v_next
  from public.instruments where id ~ ('^' || v_prefix || '\d{1,9}$');
  return v_prefix || lpad(v_next::text, 3, '0');
end $$;

create function public.register_instrument(
  p_id text, p_name text, p_specialty text default null, p_pieces_expected integer default 0,
  p_location_code text default 'RECEPCION', p_notes text default null
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_id text := upper(btrim(p_id)); v_loc public.locations; v_inst public.instruments;
begin
  v_me := private.require_staff();
  select * into v_loc from public.locations
   where center_id = v_me.center_id and code = upper(btrim(p_location_code)) and is_active;
  if not found then raise exception 'LOCATION_NOT_FOUND'; end if;
  if exists (select 1 from public.instruments where id = v_id) then raise exception 'DUPLICATE_ID'; end if;

  insert into public.instruments (id, center_id, name, specialty, pieces_expected, pieces_actual, notes,
                                  last_updated_by, last_updated_by_name)
  values (v_id, v_me.center_id, btrim(p_name), nullif(btrim(coalesce(p_specialty, '')), ''),
          greatest(coalesce(p_pieces_expected, 0), 0), greatest(coalesce(p_pieces_expected, 0), 0),
          nullif(btrim(coalesce(p_notes, '')), ''), v_me.id, v_me.full_name)
  returning * into v_inst;

  perform private.do_move(v_inst, v_loc, null, 'created', false, null, v_me.id, v_me.full_name);
  return v_id;
end $$;

create function public.update_instrument(
  p_id text, p_name text, p_specialty text, p_pieces_expected integer, p_pieces_actual integer,
  p_is_operational boolean, p_notes text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me public.profiles; v_old public.instruments;
begin
  v_me := private.require_staff();
  select * into v_old from public.instruments where id = upper(btrim(p_id)) and center_id = v_me.center_id for update;
  if not found then raise exception 'INSTRUMENT_NOT_FOUND'; end if;
  update public.instruments set
    name = btrim(p_name), specialty = nullif(btrim(coalesce(p_specialty, '')), ''),
    pieces_expected = greatest(p_pieces_expected, 0), pieces_actual = greatest(p_pieces_actual, 0),
    is_operational = p_is_operational, notes = nullif(btrim(coalesce(p_notes, '')), ''),
    last_updated_by = v_me.id, last_updated_by_name = v_me.full_name, updated_at = now()
  where id = v_old.id;
  insert into public.audit_log (center_id, actor_id, actor_name, action, entity, entity_id, details)
  values (v_me.center_id, v_me.id, v_me.full_name, 'update', 'instruments', v_old.id,
          jsonb_build_object('old', jsonb_build_object('name', v_old.name, 'specialty', v_old.specialty,
            'pieces_expected', v_old.pieces_expected, 'pieces_actual', v_old.pieces_actual,
            'is_operational', v_old.is_operational, 'notes', v_old.notes)));
end $$;

-- Movimientos ------------------------------------------------------------------
create function public.register_movement(
  p_instrument text, p_to_location uuid, p_urgent boolean default null,
  p_notes text default null, p_confirm_skip boolean default false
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

create function public.set_urgent(p_instrument text, p_urgent boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me public.profiles; v_inst public.instruments; v_now timestamptz := clock_timestamp();
begin
  v_me := private.require_active();
  select * into v_inst from public.instruments
   where id = upper(btrim(p_instrument)) and center_id = v_me.center_id for update;
  if not found then raise exception 'INSTRUMENT_NOT_FOUND'; end if;
  if v_inst.status not in ('dirty', 'washing', 'assembling', 'processing') then raise exception 'NOT_REPROCESSABLE'; end if;
  if v_inst.is_urgent = p_urgent then raise exception 'NO_CHANGE'; end if;

  update public.instruments set
    is_urgent = p_urgent,
    urgent_set_at = case when p_urgent then v_now end,
    urgent_set_by = case when p_urgent then v_me.id end,
    urgent_set_by_name = case when p_urgent then v_me.full_name end,
    urgent_reason = case when p_urgent then nullif(left(btrim(coalesce(p_reason, '')), 300), '') end,
    last_updated_by = v_me.id, last_updated_by_name = v_me.full_name, updated_at = v_now
  where id = v_inst.id;

  insert into public.movements (center_id, instrument_id, action, from_location_id, to_location_id,
                                operator_id, operator_name, is_urgent, notes, created_at)
  values (v_inst.center_id, v_inst.id, case when p_urgent then 'urgent_on' else 'urgent_off' end::public.movement_action,
          v_inst.current_location_id, v_inst.current_location_id, v_me.id, v_me.full_name, p_urgent,
          nullif(left(btrim(coalesce(p_reason, '')), 500), ''), v_now);
end $$;

-- Corrección: no se edita el historial; se agrega un movimiento "correction".
create function public.correct_movement(p_movement uuid, p_location uuid, p_reason text, p_urgent boolean default null)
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
    urgent_reason = v_prev ->> 'urgent_reason'
  where id = v_inst.id
  returning * into v_inst;

  -- 2) aplicar el movimiento correcto; el historial muestra "lugar equivocado → lugar correcto"
  return private.do_move(v_inst, v_to, v_m.to_location_id, 'correction', p_urgent, p_reason,
                         v_me.id, v_me.full_name, null, null, false, v_m.id);
end $$;

-- Equipos ------------------------------------------------------------------------
create function public.set_machine_status(p_machine uuid, p_status public.machine_status)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me public.profiles;
begin
  v_me := private.require_staff();
  if p_status = 'in_use' then raise exception 'INVALID_STATUS'; end if;
  if exists (select 1 from public.machine_cycles where machine_id = p_machine and status = 'running') then
    raise exception 'MACHINE_BUSY';
  end if;
  update public.machines set status = p_status where id = p_machine and center_id = v_me.center_id;
  if not found then raise exception 'MACHINE_NOT_FOUND'; end if;
end $$;

create function public.load_machine(
  p_machine uuid, p_instruments text[], p_program text default null, p_confirm_skip boolean default false
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_machine public.machines; v_stage public.location_kind; v_target public.locations;
  v_cycle uuid := gen_random_uuid(); v_id text; v_inst public.instruments; v_from_kind public.location_kind;
  v_expected public.location_kind[]; v_skip boolean; v_ids text[];
begin
  v_me := private.require_staff();
  select * into v_machine from public.machines where id = p_machine and center_id = v_me.center_id for update;
  if not found then raise exception 'MACHINE_NOT_FOUND'; end if;
  if v_machine.status <> 'available' then raise exception 'MACHINE_NOT_AVAILABLE'; end if;

  select array_agg(distinct upper(btrim(x))) into v_ids from unnest(p_instruments) x where btrim(x) <> '';
  if v_ids is null or cardinality(v_ids) = 0 then raise exception 'NO_INSTRUMENTS'; end if;
  if cardinality(v_ids) > 60 then raise exception 'TOO_MANY_INSTRUMENTS'; end if;

  v_stage := private.machine_stage(v_machine.type);
  if v_stage is null then raise exception 'UNSUPPORTED_MACHINE_TYPE'; end if;   -- tipo "other": solo se cuenta su disponibilidad
  v_expected := case v_stage
    when 'washing' then array['dirty', 'washing']::public.location_kind[]
    else array['assembly', 'processing']::public.location_kind[] end;
  select * into v_target from public.locations
   where center_id = v_me.center_id and kind = v_stage and is_active order by sort_order limit 1;
  if not found then raise exception 'LOCATION_NOT_FOUND'; end if;

  insert into public.machine_cycles (id, center_id, machine_id, program, started_by, started_by_name)
  values (v_cycle, v_me.center_id, v_machine.id, nullif(left(btrim(coalesce(p_program, '')), 80), ''), v_me.id, v_me.full_name);

  foreach v_id in array v_ids loop
    select * into v_inst from public.instruments where id = v_id and center_id = v_me.center_id for update;
    if not found then raise exception 'INSTRUMENT_NOT_FOUND' using detail = v_id; end if;
    if v_inst.status = 'returned' then raise exception 'RETURNED_TO_PROVIDER' using detail = v_id; end if;
    if exists (select 1 from public.machine_cycle_items where instrument_id = v_id and active) then
      raise exception 'IN_MACHINE_CYCLE' using detail = v_id;
    end if;
    if v_stage = 'processing' and not v_inst.is_operational then
      raise exception 'NOT_OPERATIONAL' using detail = v_id;
    end if;
    select kind into v_from_kind from public.locations where id = v_inst.current_location_id;
    v_skip := not (v_from_kind = any (v_expected));
    if v_skip and not p_confirm_skip then
      raise exception 'WRONG_STAGE' using detail = v_id;
    end if;

    insert into public.machine_cycle_items (cycle_id, instrument_id, center_id) values (v_cycle, v_id, v_me.center_id);
    perform private.do_move(
      v_inst, v_target, v_inst.current_location_id, 'machine_load', null, null, v_me.id, v_me.full_name,
      v_machine.id, v_cycle, v_skip
    );
  end loop;

  update public.machines set status = 'in_use' where id = v_machine.id;
  return v_cycle;
end $$;

create function public.finish_cycle(p_cycle uuid, p_success boolean, p_notes text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_cycle public.machine_cycles; v_machine public.machines; v_stage public.location_kind;
  v_dest_kind public.location_kind; v_dest public.locations; v_item record; v_inst public.instruments;
  v_urgent boolean;
begin
  v_me := private.require_staff();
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
end $$;

create function public.remove_from_cycle(p_cycle uuid, p_instrument text, p_to_location uuid, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_cycle public.machine_cycles; v_inst public.instruments; v_to public.locations;
  v_from_kind public.location_kind;
begin
  v_me := private.require_staff();
  select * into v_cycle from public.machine_cycles where id = p_cycle and center_id = v_me.center_id for update;
  if not found or v_cycle.status <> 'running' then raise exception 'CYCLE_NOT_RUNNING'; end if;
  if not exists (select 1 from public.machine_cycle_items
                  where cycle_id = p_cycle and instrument_id = upper(btrim(p_instrument)) and active) then
    raise exception 'INSTRUMENT_NOT_IN_CYCLE';
  end if;
  select * into v_to from public.locations where id = p_to_location and center_id = v_me.center_id and is_active;
  if not found then raise exception 'LOCATION_NOT_FOUND'; end if;
  if v_to.kind in ('sterile_central', 'sterile_or') then raise exception 'USE_FINISH_CYCLE'; end if;
  select * into v_inst from public.instruments where id = upper(btrim(p_instrument)) for update;
  select kind into v_from_kind from public.locations where id = v_inst.current_location_id;

  update public.machine_cycle_items set active = false where cycle_id = p_cycle and instrument_id = v_inst.id;
  perform private.do_move(v_inst, v_to, v_inst.current_location_id, 'machine_unload', null,
                          coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Retirada del equipo'),
                          v_me.id, v_me.full_name, v_cycle.machine_id, p_cycle,
                          not private.transition_ok(v_from_kind, v_to.kind) and v_from_kind <> v_to.kind);

  if not exists (select 1 from public.machine_cycle_items where cycle_id = p_cycle and active) then
    update public.machine_cycles set status = 'aborted', ended_at = now(), ended_by = v_me.id, ended_by_name = v_me.full_name
     where id = p_cycle;
    update public.machines set status = 'available' where id = v_cycle.machine_id;
  end if;
end $$;

-- Proveedores externos (cajas en tránsito) ---------------------------------------
create function public.register_loan_batch(
  p_provider uuid, p_reference text, p_expected_return date, p_notes text, p_items jsonb, p_urgent boolean default false
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_prov public.providers; v_loc public.locations; v_batch uuid := gen_random_uuid();
  v_item jsonb; v_id text; v_inst public.instruments; v_created jsonb := '[]'::jsonb; v_pieces integer;
begin
  v_me := private.require_staff();
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'NO_ITEMS'; end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'TOO_MANY_ITEMS'; end if;

  select * into v_prov from public.providers where id = p_provider and center_id = v_me.center_id and is_active for update;
  if not found then raise exception 'PROVIDER_NOT_FOUND'; end if;
  select * into v_loc from public.locations where center_id = v_me.center_id and kind = 'dirty' and is_active order by sort_order limit 1;
  if not found then raise exception 'LOCATION_NOT_FOUND'; end if;

  insert into public.loan_batches (id, center_id, provider_id, reference, expected_return_on, notes, received_by, received_by_name)
  values (v_batch, v_me.center_id, v_prov.id, nullif(left(btrim(coalesce(p_reference, '')), 80), ''),
          p_expected_return, nullif(left(btrim(coalesce(p_notes, '')), 500), ''), v_me.id, v_me.full_name);

  for v_item in select * from jsonb_array_elements(p_items) loop
    if length(btrim(coalesce(v_item ->> 'name', ''))) < 2 then raise exception 'ITEM_NAME_REQUIRED'; end if;
    v_pieces := coalesce(nullif(v_item ->> 'pieces_expected', '')::integer, 0);
    v_id := 'EXT-' || v_prov.code || '-' || lpad(v_prov.next_seq::text, 3, '0');
    v_prov.next_seq := v_prov.next_seq + 1;

    insert into public.instruments (id, center_id, name, specialty, ownership, provider_id, loan_batch_id,
                                    pieces_expected, pieces_actual, last_updated_by, last_updated_by_name)
    values (v_id, v_me.center_id, btrim(v_item ->> 'name'), nullif(btrim(coalesce(v_item ->> 'specialty', '')), ''),
            'external', v_prov.id, v_batch, greatest(v_pieces, 0), greatest(v_pieces, 0), v_me.id, v_me.full_name)
    returning * into v_inst;

    perform private.do_move(v_inst, v_loc, null, 'intake', p_urgent,
                            case when p_urgent then 'Cirugía en tránsito: ingreso urgente' else null end,
                            v_me.id, v_me.full_name);
    v_created := v_created || jsonb_build_array(jsonb_build_object('id', v_id, 'name', btrim(v_item ->> 'name')));
  end loop;

  update public.providers set next_seq = v_prov.next_seq where id = v_prov.id;
  return jsonb_build_object('batch_id', v_batch, 'items', v_created);
end $$;

create function public.return_to_provider(p_instruments text[], p_notes text default null)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.profiles; v_loc public.locations; v_id text; v_inst public.instruments; v_n integer := 0;
begin
  v_me := private.require_staff();
  select * into v_loc from public.locations where center_id = v_me.center_id and kind = 'external_out' and is_active limit 1;
  if not found then raise exception 'LOCATION_NOT_FOUND'; end if;
  foreach v_id in array p_instruments loop
    select * into v_inst from public.instruments where id = upper(btrim(v_id)) and center_id = v_me.center_id for update;
    if not found then raise exception 'INSTRUMENT_NOT_FOUND' using detail = v_id; end if;
    if v_inst.ownership <> 'external' then raise exception 'NOT_EXTERNAL' using detail = v_id; end if;
    if v_inst.status = 'returned' then raise exception 'RETURNED_TO_PROVIDER' using detail = v_id; end if;
    if v_inst.status = 'in_use' then raise exception 'IN_USE' using detail = v_id; end if;
    if exists (select 1 from public.machine_cycle_items where instrument_id = v_inst.id and active) then
      raise exception 'IN_MACHINE_CYCLE' using detail = v_id;
    end if;
    perform private.do_move(v_inst, v_loc, v_inst.current_location_id, 'return_to_provider', false,
                            p_notes, v_me.id, v_me.full_name);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ------------------------------------------------------------ permisos -------
-- Nada se hereda por defecto: se concede explícitamente.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.centers, public.locations, public.machines, public.providers, public.loan_batches,
  public.instruments, public.machine_cycles, public.machine_cycle_items, public.movements, public.audit_log
  to authenticated;
grant select (id, center_id, full_name, role, status, created_at) on public.profiles to authenticated;  -- sin email
grant select on public.instrument_overview, public.movement_history, public.machine_overview, public.location_counts
  to authenticated;
grant insert (center_id, name, type, notes) on public.machines to authenticated;
grant update (name, type, notes) on public.machines to authenticated;
grant insert (center_id, name, code, tax_id, contact_name, phone, email, notes) on public.providers to authenticated;
grant update (name, tax_id, contact_name, phone, email, notes, is_active) on public.providers to authenticated;

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
  loop
    execute format('revoke all on function %s from public, anon', r.fn);
    execute format('grant execute on function %s to authenticated', r.fn);
  end loop;
end $$;

-- ------------------------------------------------------ datos de referencia --
insert into public.centers (id, name) values ('RED_SALUD_TEMUCO', 'Red Salud Temuco');

create function private.seed_center_locations(p_center text) returns void
language sql security definer set search_path = ''
as $$
  insert into public.locations (center_id, code, name, kind, sort_order) values
    (p_center, 'RECEPCION', 'Recepción de material (área sucia)', 'dirty', 10),
    (p_center, 'LAVADO', 'Área de lavado', 'washing', 20),
    (p_center, 'ARMADO', 'Área de armado', 'assembly', 30),
    (p_center, 'EN_PROCESO', 'En proceso (autoclaves / equipos)', 'processing', 40),
    (p_center, 'CENTRAL_ESTERIL', 'Central de esterilización (estéril)', 'sterile_central', 50),
    (p_center, 'BODEGA_ESTERIL', 'Bodega estéril de pabellón', 'sterile_or', 60),
    (p_center, 'PAB1', 'Pabellón 1', 'or_room', 101),
    (p_center, 'PAB2', 'Pabellón 2', 'or_room', 102),
    (p_center, 'PAB3', 'Pabellón 3', 'or_room', 103),
    (p_center, 'PAB4', 'Pabellón 4', 'or_room', 104),
    (p_center, 'PAB5', 'Pabellón 5', 'or_room', 105),
    (p_center, 'PAB6', 'Pabellón 6', 'or_room', 106),
    (p_center, 'PAB7', 'Pabellón 7 (Hemodinamia)', 'or_room', 107),
    (p_center, 'PAB8', 'Pabellón 8', 'or_room', 108),
    (p_center, 'FUERA_SERVICIO', 'Fuera de servicio / detenida', 'out_of_service', 200),
    (p_center, 'DEVUELTA_PROVEEDOR', 'Devuelta al proveedor', 'external_out', 210);
$$;
select private.seed_center_locations('RED_SALUD_TEMUCO');

-- ------------------------------------------------------------ realtime -------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.instruments, public.movements, public.machines, public.machine_cycles;
  end if;
end $$;
