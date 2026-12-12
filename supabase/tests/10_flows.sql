-- Pruebas de flujos, permisos y aislamiento. Todo corre en una transacción y termina en ROLLBACK.
\set ON_ERROR_STOP on
begin;

create schema test;
grant usage on schema test to public;

create function test.login(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  execute 'set local role authenticated';
end $$;
create function test.logout() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); end $$;
create function test.assert(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin if p_cond is not true then raise exception 'ASSERT FALLIDO: %', p_msg; end if; raise notice 'ok  - %', p_msg; end $$;
create function test.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like '%' || p_like || '%' then raise notice 'ok  - falla como se espera (%)', p_like; return; end if;
    raise exception 'ERROR INESPERADO en [%]: % (esperaba %)', p_sql, sqlerrm, p_like;
  end;
  raise exception 'NO FALLO: [%] (esperaba %)', p_sql, p_like;
end $$;
create function test.loc(p_code text) returns uuid language sql stable as
$$ select id from public.locations where code = p_code and center_id = 'RED_SALUD_TEMUCO' $$;

-- Pasa una caja que está en ARMADO por el autoclave 1 (ciclo exitoso): ya no se puede llegar a EN_PROCESO sin equipo.
create function test.autoclave(p_id text) returns void language plpgsql as $$
declare v_cycle uuid;
begin
  v_cycle := public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array[p_id],
                                'T-' || left(gen_random_uuid()::text, 8), 18, 'Prueba');
  perform public.finish_cycle(v_cycle, true);
end $$;

-- ------------------------------------------------------ equipos iniciales -----
select test.assert((select count(*) = 6 and count(*) filter (where type = 'autoclave') = 3 and count(*) filter (where type = 'washer') = 2
                           and count(*) filter (where type = 'peroxide') = 1 and bool_and(status = 'available')
                    from public.machines where center_id = 'RED_SALUD_TEMUCO'),
  'el centro nace con 3 autoclaves, 2 lavadoras y 1 STERRAD, todos disponibles');
\i ../migrations/20261211000400_seed_default_machines.sql
select test.assert((select count(*) = 6 from public.machines where center_id = 'RED_SALUD_TEMUCO'), 'repetir la carga de equipos iniciales no duplica nada');
delete from public.machines where center_id = 'RED_SALUD_TEMUCO';   -- las pruebas siguientes crean sus propios equipos

-- ---------------------------------------------------------------- usuarios ---
-- Restricción de dominio de correo: solo redsalud.cl (x.cl se autoriza solo para estas pruebas).
select test.expect_error($$insert into auth.users (id, email) values (gen_random_uuid(), 'alguien@gmail.com')$$, 'EMAIL_DOMAIN_NOT_ALLOWED');
select test.expect_error($$insert into auth.users (id, email) values (gen_random_uuid(), 'a@b@redsalud.cl')$$, 'EMAIL_DOMAIN_NOT_ALLOWED');
select test.expect_error($$insert into auth.users (id, email) values (gen_random_uuid(), 'x@redsalud.cl.evil.com')$$, 'EMAIL_DOMAIN_NOT_ALLOWED');
select test.expect_error($$insert into auth.users (id, email) values (gen_random_uuid(), null)$$, 'EMAIL_DOMAIN_NOT_ALLOWED');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'Nombre.Apellido@RedSalud.CL');
select test.expect_error($$update auth.users set email = 'otro@gmail.com' where id = '00000000-0000-0000-0000-0000000000c1'$$, 'EMAIL_DOMAIN_NOT_ALLOWED');
select test.assert((select count(*) = 1 from auth.users where id = '00000000-0000-0000-0000-0000000000c1'), 'correo @redsalud.cl se acepta (sin distinguir mayúsculas) y el cambio a otro dominio se rechaza');
delete from public.profiles where id = '00000000-0000-0000-0000-0000000000c1';
delete from auth.users where id = '00000000-0000-0000-0000-0000000000c1';
select test.expect_error($$insert into private.allowed_email_domains values ('X.CL')$$, 'violates check constraint');
insert into private.allowed_email_domains (domain) values ('x.cl');
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1', 'admin@x.cl',  '{"full_name":"Ana Admin","requested_role":"admin"}'),
 ('00000000-0000-0000-0000-0000000000a2', 'ster@x.cl',   '{"full_name":"Sergio Esteril","requested_role":"esterilizacion"}'),
 ('00000000-0000-0000-0000-0000000000a3', 'enf@x.cl',    '{"full_name":"Elena Enfermera","requested_role":"enfermeria"}'),
 ('00000000-0000-0000-0000-0000000000a4', 'tens@x.cl',   '{"full_name":"Tomas Tens","requested_role":"tecnico"}'),
 ('00000000-0000-0000-0000-0000000000a5', 'pab@x.cl',    '{"full_name":"Paula Pabellon","requested_role":"pabellon"}'),
 ('00000000-0000-0000-0000-0000000000a6', 'pend@x.cl',   '{"full_name":"Pedro Pendiente"}');

select test.assert((select status = 'pending' and role = 'tecnico' from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'alta nueva queda PENDIENTE y "admin" solicitado se degrada a técnico');
select test.assert((select count(*) = 6 from public.profiles where status = 'pending'), 'los 6 usuarios quedan pendientes');

-- bootstrap del primer admin (lo que el README indica hacer en el SQL Editor)
update public.profiles set role = 'admin', status = 'active' where email = 'admin@x.cl';

select test.login('00000000-0000-0000-0000-0000000000a1');
select public.approve_user('00000000-0000-0000-0000-0000000000a2', 'esterilizacion');
select public.approve_user('00000000-0000-0000-0000-0000000000a3', 'enfermeria');
select public.approve_user('00000000-0000-0000-0000-0000000000a4', 'tecnico');
select public.approve_user('00000000-0000-0000-0000-0000000000a5', 'pabellon');
select test.assert((select count(*) = 6 from public.admin_list_users()), 'admin lista 6 usuarios (con correo)');
select test.expect_error($$select public.approve_user('00000000-0000-0000-0000-0000000000a1', 'tecnico')$$, 'CANNOT_CHANGE_SELF');
select test.logout();

-- ------------------------------------------------------------- seguridad -----
select test.login('00000000-0000-0000-0000-0000000000a6');   -- pendiente
select test.assert((select count(*) = 0 from public.instruments), 'pendiente no ve instrumental');
select test.assert((select count(*) = 1 from public.profiles), 'pendiente solo ve su propio perfil');
select test.expect_error($$select public.register_movement('X', gen_random_uuid())$$, 'NOT_ACTIVE');
select test.logout();

select test.login('00000000-0000-0000-0000-0000000000a3');   -- enfermería
select test.expect_error($$select public.approve_user('00000000-0000-0000-0000-0000000000a6', 'tecnico')$$, 'FORBIDDEN');
select test.expect_error($$select * from public.admin_list_users()$$, 'FORBIDDEN');
select test.expect_error($$update public.profiles set role = 'admin' where id = auth.uid()$$, 'permission denied');
select test.expect_error($$select email from public.profiles$$, 'permission denied');
select test.expect_error($$insert into public.instruments (id, center_id, name) values ('HACK1', 'RED_SALUD_TEMUCO', 'x')$$, 'permission denied');
select test.expect_error($$update public.instruments set name = 'x'$$, 'permission denied');
select test.expect_error($$insert into public.machines (center_id, name, type) values ('RED_SALUD_TEMUCO', 'Autoclave X', 'autoclave')$$, 'row-level security');
select test.expect_error($$select public.register_instrument('NEW-1', 'Caja nueva')$$, 'FORBIDDEN');
select test.assert((select count(*) = 0 from public.audit_log), 'enfermería no ve la auditoría');
select test.logout();

-- ------------------------------------------------------------ inventario -----
select test.login('00000000-0000-0000-0000-0000000000a2');   -- esterilización
insert into public.machines (center_id, name, type) values
  ('RED_SALUD_TEMUCO', 'Autoclave 1', 'autoclave'), ('RED_SALUD_TEMUCO', 'Autoclave 2', 'autoclave'),
  ('RED_SALUD_TEMUCO', 'Autoclave 3', 'autoclave'), ('RED_SALUD_TEMUCO', 'Autoclave 4', 'autoclave'),
  ('RED_SALUD_TEMUCO', 'Lavadora 1', 'washer'), ('RED_SALUD_TEMUCO', 'Lavadora 2', 'washer'),
  ('RED_SALUD_TEMUCO', 'Peróxido 1', 'peroxide');
select test.assert(public.next_instrument_id('WIM-C') = 'WIM-C001', 'next_instrument_id parte en 001');
select public.register_instrument('wim-c001', 'CIRUGIA N°1', 'Cirugía', 40);
select public.register_instrument('WIM-C002', 'CIRUGIA N°2', 'Cirugía', 40);
select public.register_instrument('WIM-T001', 'ARTROSCOPIA N°1', 'Traumatología', 30);
select public.register_instrument('WIM-T002', 'ARTROSCOPIA N°2', 'Traumatología', 30);
select test.assert(public.next_instrument_id('WIM-C') = 'WIM-C003', 'next_instrument_id continúa la numeración');
select test.expect_error($$select public.register_instrument('WIM-C001', 'dup')$$, 'DUPLICATE_ID');
select test.expect_error($$select public.register_instrument('WIM-S1', 'Sterile directo', null, 1, 'CENTRAL_ESTERIL')$$, 'NOT_STERILIZED');
select test.assert((select status = 'dirty' and location_code = 'RECEPCION' from public.instrument_overview where id = 'WIM-C001'),
  'caja nueva queda en recepción (área sucia) y estado sucia');

-- ciclo completo manual: sucia → lavado → armado → en proceso → estéril
select public.register_movement('WIM-C001', test.loc('LAVADO'));
select public.register_movement('WIM-C001', test.loc('ARMADO'));
select test.expect_error($$select public.register_movement('WIM-C001', test.loc('EN_PROCESO'))$$, 'MACHINE_REQUIRED');
select test.autoclave('WIM-C001');
select test.assert((select status = 'sterile' and sterilized_at is not null and expires_at > now() + interval '29 days' from public.instruments where id = 'WIM-C001'),
  'al salir de "en proceso" queda estéril con vencimiento a 30 días');
select test.expect_error($$select public.register_movement('WIM-C001', test.loc('CENTRAL_ESTERIL'))$$, 'SAME_LOCATION');
select test.expect_error($$select public.register_movement('WIM-C002', test.loc('CENTRAL_ESTERIL'))$$, 'OUT_OF_SEQUENCE');
select public.register_movement('WIM-C002', test.loc('ARMADO'), null, null, true);   -- salto confirmado
select test.assert((select out_of_sequence from public.movements where instrument_id = 'WIM-C002' order by created_at desc limit 1),
  'salto de etapa confirmado queda marcado en el historial');
select test.expect_error($$select public.register_movement('WIM-C002', test.loc('CENTRAL_ESTERIL'), null, null, true)$$, 'NOT_STERILIZED');   -- ni confirmando el salto se puede declarar estéril sin ciclo
select test.logout();

-- --------------------------------------------- pabellón + reproceso urgente ---
select test.login('00000000-0000-0000-0000-0000000000a3');   -- enfermería
select public.register_movement('WIM-C001', test.loc('PAB2'));
select test.assert((select status = 'in_use' from public.instruments where id = 'WIM-C001'), 'en pabellón queda "en uso"');
select test.expect_error($$select public.register_movement('WIM-C001', test.loc('LAVADO'))$$, 'FORBIDDEN_DESTINATION');
select public.register_movement('WIM-C001', test.loc('RECEPCION'), true, 'Cirugía siguiente en 2 horas');
select test.assert((select is_urgent and urgent_set_by_name = 'Elena Enfermera' and status = 'dirty' and sterilized_at is null
                    from public.instruments where id = 'WIM-C001'),
  'al llegar al área sucia se marca reproceso urgente (quién y cuándo), estado sucia, sin esterilización vigente');
select test.assert((select count(*) = 1 and min(location_name) like 'Recepci%' from public.instrument_overview where is_urgent),
  'la cola urgente del dashboard muestra la caja');
select test.logout();

select test.login('00000000-0000-0000-0000-0000000000a4');   -- técnico
select public.set_urgent('WIM-C002', true, 'Caja de reemplazo');
select test.assert((select is_urgent from public.instruments where id = 'WIM-C002'), 'cualquier rol puede marcar urgente una caja en reproceso');
select test.expect_error($$select public.set_urgent('WIM-C002', true)$$, 'NO_CHANGE');
select test.expect_error($$select public.set_urgent('WIM-T001', false)$$, 'NO_CHANGE');
select public.set_urgent('WIM-C002', false);
select test.assert((select count(*) = 2 from public.movements where instrument_id = 'WIM-C002' and action in ('urgent_on','urgent_off')),
  'marcar/quitar urgencia queda en el historial');
select test.logout();

-- ----------------------------------------------------------- correcciones -----
-- Dejamos C001 estéril de nuevo para probar una corrección de lugar equivocado.
select test.login('00000000-0000-0000-0000-0000000000a2');
select public.register_movement('WIM-C001', test.loc('LAVADO'));
select public.register_movement('WIM-C001', test.loc('ARMADO'));
select test.autoclave('WIM-C001');
select test.logout();

select test.login('00000000-0000-0000-0000-0000000000a3');   -- enfermería deja la caja en pabellón equivocado
select public.register_movement('WIM-C001', test.loc('PAB3'));
select public.correct_movement(
  (select id from public.movements where instrument_id = 'WIM-C001' and action = 'move' order by created_at desc limit 1),
  test.loc('PAB2'), 'Se dejó en PAB3 por error');
select test.assert((select location_code = 'PAB2' and status = 'in_use' from public.instrument_overview where id = 'WIM-C001'),
  'la corrección deja la caja en el lugar correcto');
select test.assert((select count(*) = 1 from public.movement_history where instrument_id = 'WIM-C001' and action = 'correction'
                     and from_location_name = 'Pabellón 3' and to_location_name = 'Pabellón 2' and operator_name = 'Elena Enfermera'),
  'el historial muestra "Pabellón 3 → Pabellón 2" con quién corrigió');
select test.assert((select was_corrected from public.movement_history where instrument_id = 'WIM-C001' and action = 'move' and to_location_name = 'Pabellón 3'),
  'el movimiento equivocado queda marcado como corregido (no se borra)');
select test.expect_error($$select public.correct_movement((select id from public.movements where corrects_movement_id is not null limit 1), test.loc('PAB4'), 'otra vez')$$, 'NOT_CORRECTABLE');
select test.expect_error($$select public.correct_movement(
  (select id from public.movements where instrument_id = 'WIM-C001' and action = 'move' and to_location_id = test.loc('PAB3')), test.loc('PAB4'), 'doble')$$, 'NOT_LATEST');
select test.expect_error($$select public.correct_movement(
  (select id from public.movements where instrument_id = 'WIM-C001' and action = 'move' order by created_at desc limit 1), test.loc('PAB4'), '')$$, 'REASON_REQUIRED');
select test.logout();

select test.login('00000000-0000-0000-0000-0000000000a2');   -- esterilización mueve T001 (estaba en recepción)
select public.register_movement('WIM-T001', test.loc('LAVADO'));
select test.logout();
select test.login('00000000-0000-0000-0000-0000000000a5');   -- personal de pabellón no puede corregir lo de otra persona
select test.expect_error($$select public.correct_movement(
  (select id from public.movements where instrument_id = 'WIM-T001' and action = 'move' order by created_at desc limit 1), test.loc('RECEPCION'), 'no es mío')$$, 'FORBIDDEN');
select test.logout();
select test.login('00000000-0000-0000-0000-0000000000a2');    -- esterilización sí puede
select public.correct_movement(
  (select id from public.movements where instrument_id = 'WIM-T001' and action = 'move' order by created_at desc limit 1), test.loc('RECEPCION'), 'Estaba mal escaneada');
select test.assert((select location_code = 'RECEPCION' and status = 'dirty' from public.instrument_overview where id = 'WIM-T001'), 'esterilización corrige movimientos de otros');
select test.logout();

-- el historial es inmutable incluso para el dueño de la base
select test.expect_error($$update public.movements set operator_name = 'otro'$$, 'IMMUTABLE_HISTORY');
select test.expect_error($$delete from public.movements$$, 'IMMUTABLE_HISTORY');

-- ----------------------------------------------------------------- equipos ----
select test.login('00000000-0000-0000-0000-0000000000a2');
select test.assert((select count(*) filter (where status = 'available') = 7 from public.machine_overview), '7 equipos disponibles');

-- lavadora: T001 (recepción) + T002 (recepción) → lavado
select public.load_machine((select id from public.machines where name = 'Lavadora 1'), array['WIM-T001','wim-t002'], 'Programa 1');
select test.assert((select count(*) = 2 from public.instrument_overview where in_machine_name = 'Lavadora 1' and location_code = 'LAVADO' and status = 'washing'),
  'las cajas cargadas en la lavadora pasan a LAVADO y muestran en qué equipo están');
select test.assert((select status = 'in_use' and items_count = 2 from public.machine_overview where name = 'Lavadora 1'), 'lavadora queda en uso con 2 cajas');
select test.expect_error($$select public.register_movement('WIM-T001', test.loc('ARMADO'))$$, 'IN_MACHINE_CYCLE');
select test.expect_error($$select public.load_machine((select id from public.machines where name = 'Lavadora 1'), array['WIM-C002'])$$, 'MACHINE_NOT_AVAILABLE');
select test.expect_error($$select public.load_machine((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'])$$, 'IN_MACHINE_CYCLE');
select public.finish_cycle((select cycle_id from public.machine_overview where name = 'Lavadora 1'), true);
select test.assert((select count(*) = 2 from public.instrument_overview where location_code = 'ARMADO' and id in ('WIM-T001','WIM-T002')), 'lavado OK → ARMADO');
select test.assert((select status = 'available' from public.machine_overview where name = 'Lavadora 1'), 'lavadora vuelve a disponible');

-- autoclave: éxito
select public.load_machine((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001','WIM-T002']);
select test.assert((select count(*) = 2 from public.instrument_overview where location_code = 'EN_PROCESO' and in_machine_name = 'Autoclave 1'), 'cargadas al autoclave → EN_PROCESO');
select public.finish_cycle((select cycle_id from public.machine_overview where name = 'Autoclave 1'), true, 'Ciclo 134°C OK');
select test.assert((select count(*) = 2 from public.instrument_overview where location_code = 'CENTRAL_ESTERIL' and status = 'sterile' and expires_at > now()),
  'autoclave OK → central estéril con vencimiento');

-- autoclave: falla → vuelve a armado y queda urgente
select public.register_movement('WIM-T001', test.loc('RECEPCION'), false);
select public.register_movement('WIM-T001', test.loc('LAVADO'));
select public.register_movement('WIM-T001', test.loc('ARMADO'));
select public.load_machine((select id from public.machines where name = 'Autoclave 2'), array['WIM-T001']);
select public.finish_cycle((select cycle_id from public.machine_overview where name = 'Autoclave 2'), false, 'Falla de vacío');
select test.assert((select location_code = 'ARMADO' and is_urgent and status = 'assembling' and sterilized_at is null from public.instrument_overview where id = 'WIM-T001'),
  'ciclo fallido → vuelve a ARMADO marcado urgente');
select test.assert((select count(*) filter (where status = 'available' and type = 'autoclave') = 4 from public.machine_overview), '4 autoclaves disponibles al terminar');

-- Fase 3: un ciclo fallido abre un incidente solo y deja el equipo bloqueado hasta evaluarlo
select test.assert((select blocked and incident_kind = 'cycle_failure' and incident_description = 'Falla de vacío'
                           and incident_held_pending = 0 and incident_opened_by = 'Sergio Esteril' and incident_cycle_id is not null
                    from public.machine_overview where name = 'Autoclave 2'),
  'ciclo fallido abre un incidente automático y bloquea el equipo');
select test.assert((select count(*) filter (where blocked) = 1 from public.machine_overview), 'solo el equipo con incidente aparece bloqueado');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 2'), array['WIM-T001'], 'B-1', 18)$$, 'MACHINE_BLOCKED');
select test.expect_error($$select public.load_machine((select id from public.machines where name = 'Autoclave 2'), array['WIM-T001'])$$, 'MACHINE_BLOCKED');
select test.expect_error($$select public.set_machine_status((select id from public.machines where name = 'Autoclave 2'), 'available')$$, 'MACHINE_BLOCKED');
select test.expect_error($$select public.set_machine_status((select id from public.machines where name = 'Autoclave 2'), 'maintenance')$$, 'MACHINE_BLOCKED');
select test.expect_error($$select public.open_incident((select id from public.machines where name = 'Autoclave 2'), 'other', 'Otro problema')$$, 'INCIDENT_ALREADY_OPEN');
select test.expect_error($$select public.resolve_incident((select incident_id from public.machine_overview where name = 'Autoclave 2'), 'operational', '  ')$$, 'REASON_REQUIRED');
select test.expect_error($$select public.resolve_incident((select incident_id from public.machine_overview where name = 'Autoclave 2'), null, 'Revisado')$$, 'OUTCOME_REQUIRED');
select test.expect_error($$select public.resolve_incident(gen_random_uuid(), 'operational', 'Revisado')$$, 'INCIDENT_NOT_FOUND');
select public.resolve_incident((select incident_id from public.machine_overview where name = 'Autoclave 2'), 'operational', 'Se revisó el sello; prueba de vacío OK');
select test.assert((select not blocked and status = 'available' and incident_id is null from public.machine_overview where name = 'Autoclave 2'),
  'evaluado como operativo: el equipo vuelve a quedar disponible');
select test.assert((select status = 'resolved' and outcome = 'operational' and resolved_by_name = 'Sergio Esteril' and resolved_at is not null
                           and resolution_notes like 'Se revisó el sello%'
                    from public.machine_incidents where machine_id = (select id from public.machines where name = 'Autoclave 2')),
  'la evaluación queda registrada: resultado, notas, quién y cuándo');
select test.expect_error($$select public.resolve_incident((select id from public.machine_incidents limit 1), 'operational', 'otra vez')$$, 'INCIDENT_NOT_OPEN');

-- retirar una caja de un ciclo en curso
select public.load_machine((select id from public.machines where name = 'Autoclave 3'), array['WIM-T001','WIM-T002'], null, true);   -- T002 está en estéril: etapa incorrecta confirmada
select test.expect_error($$select public.remove_from_cycle((select cycle_id from public.machine_overview where name = 'Autoclave 3'), 'WIM-T002', test.loc('CENTRAL_ESTERIL'))$$, 'USE_FINISH_CYCLE');
select public.remove_from_cycle((select cycle_id from public.machine_overview where name = 'Autoclave 3'), 'WIM-T002', test.loc('ARMADO'), 'Cargada por error');
select public.remove_from_cycle((select cycle_id from public.machine_overview where name = 'Autoclave 3'), 'WIM-T001', test.loc('ARMADO'));
select test.assert((select status = 'available' from public.machine_overview where name = 'Autoclave 3'), 'sin cajas, el ciclo se anula y el equipo queda disponible');
select public.set_machine_status((select id from public.machines where name = 'Autoclave 4'), 'maintenance');
select test.assert((select count(*) filter (where status = 'available' and type = 'autoclave') = 3 from public.machine_overview), 'mantención descuenta de disponibles');

-- Fase 2: ciclos con número, duración estimada y hora de término en el servidor
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], '', 18)$$, 'INVALID_CYCLE_NUMBER');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], null, 18)$$, 'INVALID_CYCLE_NUMBER');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], repeat('9', 31), 18)$$, 'INVALID_CYCLE_NUMBER');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], '1001', 0)$$, 'INVALID_DURATION');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], '1001', 721)$$, 'INVALID_DURATION');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], '1001', null)$$, 'INVALID_DURATION');
select test.assert((select count(*) = 0 from public.machine_cycles where cycle_number = '1001'), 'validaciones fallidas no dejan ciclos a medias');
select test.assert((select location_code = 'ARMADO' and in_machine_name is null from public.instrument_overview where id = 'WIM-T001'), 'validaciones fallidas no mueven la caja');

select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001','WIM-T002'], ' 2045 ', 18, 'Instrumental 134 °C');
select test.assert((select cycle_number = '2045' and cycle_duration_min = 18 and items_count = 2 and cycle_phase = 'running'
                           and cycle_expected_end_at between cycle_started_at + interval '17 minutes 59 seconds' and cycle_started_at + interval '18 minutes 1 second'
                    from public.machine_overview where name = 'Autoclave 1'),
  'start_cycle guarda número (sin espacios), duración, término = inicio + duración y fase "running"');
select test.assert((select count(*) = 2 and bool_and(location_code = 'EN_PROCESO') from public.instrument_overview where in_machine_name = 'Autoclave 1'),
  'varias cajas por carga, cada una con su trazabilidad (ubicación y equipo)');
select test.assert((select count(*) = 2 from public.movements where cycle_id = (select cycle_id from public.machine_overview where name = 'Autoclave 1') and action = 'machine_load'),
  'cada caja deja su propio movimiento de carga ligado al ciclo');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-C002'], '2046', 18)$$, 'MACHINE_NOT_AVAILABLE');

-- el número de ciclo no se repite en el mismo equipo, pero sí puede repetirse en otro
select public.finish_cycle((select cycle_id from public.machine_overview where name = 'Autoclave 1'), true);
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], '2045', 18)$$, 'DUPLICATE_CYCLE_NUMBER');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], ' 2045', 18)$$, 'DUPLICATE_CYCLE_NUMBER');

select test.logout();

-- ciclo "vencido": al pasar la hora estimada queda pendiente de confirmar, sin liberar las cajas
select test.login('00000000-0000-0000-0000-0000000000a2');
select public.register_movement('WIM-T001', test.loc('ARMADO'));   -- vuelve de estéril a armado para otro ciclo
select public.start_cycle((select id from public.machines where name = 'Autoclave 2'), array['WIM-T001'], '2045', 30);   -- mismo número que en otro equipo: permitido
select test.logout();
update public.machine_cycles set expected_end_at = now() - interval '1 minute'
 where cycle_number = '2045' and status = 'running';   -- simula el paso del tiempo (como dueño de la base)
select test.login('00000000-0000-0000-0000-0000000000a2');
select test.assert((select cycle_phase = 'awaiting_confirmation' and status = 'in_use' and items_count = 1 from public.machine_overview where name = 'Autoclave 2'),
  'pasada la hora estimada el ciclo queda "pendiente de confirmación" y el equipo sigue en uso');
select test.assert((select location_code = 'EN_PROCESO' and in_machine_name = 'Autoclave 2' and status = 'processing' from public.instrument_overview where id = 'WIM-T001'),
  'las cajas NO se liberan solas al terminar el tiempo');
select public.finish_cycle((select cycle_id from public.machine_overview where name = 'Autoclave 2'), true, 'Resultado confirmado por el operador');
select test.assert((select location_code = 'CENTRAL_ESTERIL' and status = 'sterile' from public.instrument_overview where id = 'WIM-T001'),
  'al confirmar el resultado real, las cajas pasan a estéril');
select test.assert((select status = 'completed' and ended_by_name is not null from public.machine_cycles where cycle_number = '2045' and machine_id = (select id from public.machines where name = 'Autoclave 2')),
  'la confirmación queda registrada con quién y cuándo');
select test.logout();

-- los ciclos antiguos (load_machine) siguen funcionando y se ven sin número ni hora de término
select test.login('00000000-0000-0000-0000-0000000000a2');
select public.register_movement('WIM-T002', test.loc('ARMADO'));
select public.load_machine((select id from public.machines where name = 'Autoclave 3'), array['WIM-T002'], 'Programa antiguo');
select test.assert((select cycle_number is null and cycle_expected_end_at is null and cycle_phase = 'running' from public.machine_overview where name = 'Autoclave 3'),
  'ciclo cargado con la función antigua: sin número ni término estimado, sin romper la vista');
select public.finish_cycle((select cycle_id from public.machine_overview where name = 'Autoclave 3'), true);
select test.logout();

-- ------------------------------------------- Fase 3: incidentes y retención --
select test.login('00000000-0000-0000-0000-0000000000a2');
select test.expect_error($$select public.open_incident((select id from public.machines where name = 'Autoclave 2'), 'other', 'ab')$$, 'INVALID_DESCRIPTION');
select test.expect_error($$select public.open_incident(gen_random_uuid(), 'other', 'Equipo inexistente')$$, 'MACHINE_NOT_FOUND');
select test.expect_error($$select public.open_incident((select id from public.machines where name = 'Autoclave 2'), 'other', 'Ciclo ajeno', gen_random_uuid())$$, 'CYCLE_NOT_FOUND');
select test.expect_error($$select public.open_incident((select id from public.machines where name = 'Autoclave 2'), 'other', 'Ciclo de otro equipo',
  (select id from public.machine_cycles where program = 'Programa antiguo'))$$, 'CYCLE_NOT_FOUND');

-- A) indicador biológico positivo en un ciclo ya terminado: se retienen las cajas que siguen en estéril/pabellón
select public.register_movement('WIM-T001', test.loc('PAB1'));   -- T001 ya salió a pabellón; T002 sigue en central estéril
select public.open_incident((select id from public.machines where name = 'Autoclave 2'), 'indicator_failure', 'Indicador biológico positivo',
  (select id from public.machine_cycles where cycle_number = '2045' and machine_id = (select id from public.machines where name = 'Autoclave 2')));
select test.assert((select blocked and incident_kind = 'indicator_failure' and incident_held_pending = 1 from public.machine_overview where name = 'Autoclave 2'),
  'incidente sobre ciclo terminado: equipo bloqueado y 1 caja retenida pendiente');
select test.assert((select held_incident_id is not null and held_reason = 'Indicador biológico positivo' and held_machine_name = 'Autoclave 2' and location_code = 'PAB1'
                    from public.instrument_overview where id = 'WIM-T001'), 'la caja del ciclo queda retenida (sigue en pabellón) con motivo y equipo');
select test.assert((select held_incident_id is null from public.instrument_overview where id = 'WIM-T002'), 'otra caja (de otro ciclo) no se retiene');
select test.assert((select held_count = 1 from public.machine_incidents where kind = 'indicator_failure'), 'el incidente guarda cuántas cajas retuvo');
select test.assert((select count(*) = 1 and bool_and(notes like 'Retenida por incidente en Autoclave 2: Indicador biológico positivo%') from public.movements where instrument_id = 'WIM-T001' and action = 'hold'),
  'la retención queda en el historial de la caja');
select test.expect_error($$select public.register_movement('WIM-T001', test.loc('PAB2'))$$, 'BOX_HELD');
select test.expect_error($$select public.register_movement('WIM-T001', test.loc('CENTRAL_ESTERIL'), null, null, true)$$, 'BOX_HELD');
select test.expect_error($$select public.register_movement('WIM-T001', test.loc('BODEGA_ESTERIL'), null, null, true)$$, 'BOX_HELD');
select test.assert((select location_code = 'PAB1' and held_incident_id is not null from public.instrument_overview where id = 'WIM-T001'), 'los intentos rechazados no mueven la caja ni levantan la retención');
select test.expect_error($$select public.resolve_incident((select incident_id from public.machine_overview where name = 'Autoclave 2'), 'maintenance', 'Se envía a mantención')$$, 'HELD_BOXES_PENDING');
select test.expect_error($$select public.release_held_box('WIM-T002', true)$$, 'NOT_HELD');
select test.expect_error($$select public.release_held_box('NO-EXISTE', true)$$, 'INSTRUMENT_NOT_FOUND');
select public.release_held_box('WIM-T001', true, 'Reprocesar completo');
select test.assert((select location_code = 'RECEPCION' and is_urgent and status = 'dirty' and held_incident_id is null and sterilized_at is null
                    from public.instrument_overview where id = 'WIM-T001'),
  'reprocesar una caja retenida que estaba en pabellón: vuelve al área sucia, urgente y sin retención');
select test.assert((select count(*) = 1 and bool_and(to_location_id = test.loc('RECEPCION')) from public.movements where instrument_id = 'WIM-T001' and action = 'hold_release' and notes = 'Reprocesar completo'),
  'la liberación queda en el historial de la caja');
select public.resolve_incident((select incident_id from public.machine_overview where name = 'Autoclave 2'), 'maintenance', 'Se envía a mantención preventiva');
select test.assert((select status = 'maintenance' and not blocked from public.machine_overview where name = 'Autoclave 2'), 'evaluado como mantención: el equipo queda en mantención');
select public.set_machine_status((select id from public.machines where name = 'Autoclave 2'), 'available');

-- B) cajas retenidas en central estéril: liberar sin reprocesar exige justificación y la caja sigue estéril
select public.open_incident((select id from public.machines where name = 'Autoclave 3'), 'indicator_failure', 'Control biológico dudoso',
  (select id from public.machine_cycles where program = 'Programa antiguo'));
select test.assert((select held_incident_id is not null and location_code = 'CENTRAL_ESTERIL' and status = 'sterile' from public.instrument_overview where id = 'WIM-T002'),
  'caja estéril del ciclo queda retenida sin cambiar de lugar ni de estado');
select test.expect_error($$select public.release_held_box('WIM-T002', false)$$, 'REASON_REQUIRED');
select test.expect_error($$select public.release_held_box('WIM-T002', false, 'ok')$$, 'REASON_REQUIRED');
select public.release_held_box('WIM-T002', false, 'Repetición del control: negativo');
select test.assert((select held_incident_id is null and location_code = 'CENTRAL_ESTERIL' and status = 'sterile' and expires_at > now() from public.instrument_overview where id = 'WIM-T002'),
  'liberada sin reprocesar: sigue estéril y vigente');
select test.assert((select count(*) = 1 and bool_and(notes = 'Liberada sin reprocesar: Repetición del control: negativo') from public.movements where instrument_id = 'WIM-T002' and action = 'hold_release'),
  'la liberación sin reprocesar queda con su justificación');
select public.register_movement('WIM-T002', test.loc('PAB1'));
select public.register_movement('WIM-T002', test.loc('CENTRAL_ESTERIL'));   -- vuelve a central: ya no está retenida
select public.resolve_incident((select incident_id from public.machine_overview where name = 'Autoclave 3'), 'operational', 'Control repetido negativo');

-- B2) sin retener cajas
select public.open_incident((select id from public.machines where name = 'Autoclave 3'), 'indicator_failure', 'Aviso sin retención',
  (select id from public.machine_cycles where program = 'Programa antiguo'), false);
select test.assert((select held_count = 0 and status = 'open' from public.machine_incidents where description = 'Aviso sin retención')
                   and (select held_incident_id is null from public.instruments where id = 'WIM-T002'), 'con p_hold_boxes en falso no se retiene ninguna caja');
select public.resolve_incident((select incident_id from public.machine_overview where name = 'Autoclave 3'), 'operational', 'Sin novedades');

-- E) una caja retenida que se reprocesa por la vía normal pierde la retención; corregir ese movimiento no la salta
select public.open_incident((select id from public.machines where name = 'Autoclave 3'), 'other', 'Revisión de rutina del equipo',
  (select id from public.machine_cycles where program = 'Programa antiguo'));
select test.assert((select held_incident_id is not null from public.instruments where id = 'WIM-T002'), 'una caja ya liberada puede volver a retenerse en otro incidente');
select public.register_movement('WIM-T002', test.loc('RECEPCION'));
select test.assert((select held_incident_id is null and held_at is null and location_code = 'RECEPCION' from public.instrument_overview where id = 'WIM-T002'),
  'mover una caja retenida a reprocesar (área sucia) levanta la retención');
select test.expect_error($$select public.correct_movement((select id from public.movements where instrument_id = 'WIM-T002' and action = 'move' order by created_at desc limit 1), test.loc('PAB1'), 'Corrección de prueba')$$, 'BOX_HELD');
select test.assert((select location_code = 'RECEPCION' and held_incident_id is null from public.instrument_overview where id = 'WIM-T002'), 'la corrección rechazada no cambia nada');
select public.resolve_incident((select incident_id from public.machine_overview where name = 'Autoclave 3'), 'operational', 'Sin hallazgos');

-- C) incidente mecánico sin ciclo: bloquea y se evalúa como fuera de servicio
select public.open_incident((select id from public.machines where name = 'Lavadora 1'), 'mechanical', 'Fuga de agua en la puerta');
select test.assert((select blocked and incident_cycle_id is null and incident_held_pending = 0 from public.machine_overview where name = 'Lavadora 1'), 'incidente mecánico sin ciclo bloquea el equipo');
select test.expect_error($$select public.load_machine((select id from public.machines where name = 'Lavadora 1'), array['WIM-C001'])$$, 'MACHINE_BLOCKED');
select public.resolve_incident((select incident_id from public.machine_overview where name = 'Lavadora 1'), 'out_of_service', 'Requiere cambio de sello; sin fecha');
select test.assert((select status = 'out_of_service' and not blocked from public.machine_overview where name = 'Lavadora 1'), 'evaluado como fuera de servicio: el equipo queda fuera de servicio');
select public.set_machine_status((select id from public.machines where name = 'Lavadora 1'), 'available');

-- D) incidente con un ciclo en curso: el ciclo se anula y sus cajas vuelven a armado como urgentes
select public.register_movement('WIM-T001', test.loc('LAVADO'));
select public.register_movement('WIM-T001', test.loc('ARMADO'));
select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], '3001', 30);
select public.open_incident((select id from public.machines where name = 'Autoclave 1'), 'mechanical', 'Alarma de presión durante el ciclo');
select test.assert((select blocked and cycle_id is null and incident_cycle_id is not null and incident_held_pending = 0 from public.machine_overview where name = 'Autoclave 1'),
  'incidente con ciclo en curso: equipo bloqueado y sin ciclo activo');
select test.assert((select status = 'failed' and ended_by_name = 'Sergio Esteril' from public.machine_cycles where cycle_number = '3001'), 'el ciclo en curso queda como fallido');
select test.assert((select location_code = 'ARMADO' and is_urgent and status = 'assembling' and in_machine_name is null from public.instrument_overview where id = 'WIM-T001'),
  'las cajas del ciclo anulado vuelven a armado como urgentes');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-T001'], '3002', 30)$$, 'MACHINE_BLOCKED');
select public.resolve_incident((select incident_id from public.machine_overview where name = 'Autoclave 1'), 'operational', 'Sensor de presión recalibrado');
select test.assert((select count(*) filter (where blocked) = 0 from public.machine_overview), 'sin incidentes abiertos no queda ningún equipo bloqueado');
select test.assert((select count(*) = 7 from public.machine_incidents where status = 'resolved') and (select count(*) = 7 from public.machine_incidents),
  'quedan 7 incidentes evaluados en el registro (1 automático por ciclo fallido y 6 abiertos a mano)');
select test.expect_error($$update public.machine_incidents set description = 'cambiado'$$, 'permission denied');
select test.logout();

-- incidentes: solo esterilización y administración los gestionan; el resto los ve
select test.login('00000000-0000-0000-0000-0000000000a3');
select test.expect_error($$select public.open_incident((select id from public.machines where name = 'Autoclave 1'), 'other', 'Intento de enfermería')$$, 'FORBIDDEN');
select test.expect_error($$select public.release_held_box('WIM-T001', true)$$, 'FORBIDDEN');
select test.expect_error($$select public.resolve_incident((select id from public.machine_incidents limit 1), 'operational', 'Intento')$$, 'FORBIDDEN');
select test.expect_error($$insert into public.machine_incidents (center_id, machine_id, kind, description, opened_by_name)
  values ('RED_SALUD_TEMUCO', (select id from public.machines limit 1), 'other', 'directo', 'x')$$, 'permission denied');
select test.assert((select count(*) = 7 from public.machine_incidents), 'enfermería puede ver el registro de incidentes');
select test.logout();

-- pabellón / enfermería no pueden iniciar ciclos
select test.login('00000000-0000-0000-0000-0000000000a3');
select test.expect_error($$select public.start_cycle((select id from public.machines where name = 'Autoclave 1'), array['WIM-C001'], '9999', 18)$$, 'FORBIDDEN');
select test.logout();

select test.login('00000000-0000-0000-0000-0000000000a3');
select test.expect_error($$select public.load_machine((select id from public.machines where name = 'Autoclave 1'), array['WIM-C001'])$$, 'FORBIDDEN');
select test.assert((select count(*) = 7 from public.machines), 'todo el personal puede ver los equipos');
select test.logout();

-- ------------------------------------------------- proveedores externos -------
select test.login('00000000-0000-0000-0000-0000000000a2');
insert into public.providers (center_id, name, code, tax_id) values ('RED_SALUD_TEMUCO', 'Empresa X Ortopedia', 'EMPX', '76.123.456-7');
select public.register_loan_batch(
  (select id from public.providers where code = 'EMPX'), 'GD-1001', current_date + 3, 'Cirugía en tránsito',
  '[{"name":"Caja Cadera 1","specialty":"Traumatología","pieces_expected":60},{"name":"Caja Cadera 2","pieces_expected":60},
    {"name":"Caja Rodilla","pieces_expected":45},{"name":"Motor","pieces_expected":10},{"name":"Instrumental fino","pieces_expected":20}]'::jsonb,
  true);
select test.assert((select count(*) = 5 and bool_and(is_urgent) and bool_and(location_code = 'RECEPCION') and min(id) = 'EXT-EMPX-001' and max(id) = 'EXT-EMPX-005'
                    from public.instrument_overview where provider_name = 'Empresa X Ortopedia'),
  '5 cajas de la empresa X ingresan con códigos EXT-EMPX-001..005, en área sucia y urgentes');
select public.register_loan_batch((select id from public.providers where code = 'EMPX'), null, null, null, '[{"name":"Caja extra"}]'::jsonb);
select test.assert((select count(*) = 1 from public.instruments where id = 'EXT-EMPX-006'), 'el siguiente lote continúa la numeración (006)');
select test.assert((select count(*) = 6 from public.instrument_overview where ownership = 'external'), 'inventario filtra cajas externas por proveedor');
select test.expect_error($$select public.register_loan_batch((select id from public.providers where code = 'EMPX'), null, null, null, '[]'::jsonb)$$, 'NO_ITEMS');
select test.expect_error($$select public.register_loan_batch((select id from public.providers where code = 'EMPX'), null, null, null, '[{"name":"x"}]'::jsonb)$$, 'ITEM_NAME_REQUIRED');
select test.expect_error($$select public.return_to_provider(array['WIM-C002'])$$, 'NOT_EXTERNAL');
select public.return_to_provider(array['EXT-EMPX-001','EXT-EMPX-002'], 'Devolución tras cirugía');
select test.assert((select count(*) = 2 and bool_and(status = 'returned') and bool_and(not is_urgent) from public.instrument_overview where id in ('EXT-EMPX-001','EXT-EMPX-002')),
  'devolución al proveedor deja la caja "devuelta" y sin urgencia');
select test.expect_error($$select public.register_movement('EXT-EMPX-001', test.loc('PAB1'))$$, 'RETURNED_TO_PROVIDER');
select test.logout();

-- ------------------------------------------------ vencimiento y no operativa ---
update public.instruments set status = 'sterile', sterilized_at = now() - interval '31 days', expires_at = now() - interval '1 day' where id = 'WIM-T002';
select test.assert((select effective_status = 'expired' and is_expired from public.instrument_overview where id = 'WIM-T002'), 'estéril vencida se muestra como "expired"');
select test.login('00000000-0000-0000-0000-0000000000a2');
select public.update_instrument('WIM-T002', 'ARTROSCOPIA N°2', 'Traumatología', 30, 28, false, 'Faltan 2 piezas');
select test.expect_error($$select public.register_movement('WIM-T002', test.loc('PAB1'), null, null, true)$$, 'NOT_OPERATIONAL');
select test.logout();

-- ------------------------------------------------- aislamiento multicentro ----
insert into public.centers (id, name) values ('OTRO_CENTRO', 'Otro centro');
select private.seed_center_locations('OTRO_CENTRO');
update public.centers set signup_open = false where id = 'RED_SALUD_TEMUCO';
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'otro@x.cl', '{"full_name":"Otro Admin"}');
update public.profiles set role = 'admin', status = 'active' where email = 'otro@x.cl';
select test.assert((select center_id = 'OTRO_CENTRO' from public.profiles where email = 'otro@x.cl'), 'alta nueva cae en el centro con registro abierto');
select test.login('00000000-0000-0000-0000-0000000000b1');
select test.assert((select count(*) = 0 from public.instruments), 'otro centro no ve instrumental ajeno');
select test.assert((select count(*) = 0 from public.movements), 'otro centro no ve historial ajeno');
select test.assert((select count(*) = 0 from public.machines), 'otro centro no ve equipos ajenos');
select test.assert((select count(*) = 1 from public.centers), 'solo ve su centro');
select test.expect_error($$select public.register_movement('WIM-C001', (select id from public.locations where code = 'PAB1' limit 1))$$, 'INSTRUMENT_NOT_FOUND');
select test.expect_error($$select public.approve_user('00000000-0000-0000-0000-0000000000a5', 'admin')$$, 'USER_NOT_FOUND');
select test.assert((select count(*) = 0 from public.machine_incidents), 'otro centro no ve incidentes ajenos');
select test.expect_error($$select public.open_incident((select id from public.machines limit 1), 'other', 'Intento entre centros')$$, 'MACHINE_NOT_FOUND');
select test.logout();

-- ---------------------------------------------------------------- auditoría ---
select test.login('00000000-0000-0000-0000-0000000000a1');
select test.assert((select count(*) > 0 from public.audit_log where entity = 'profiles'), 'admin ve auditoría de cambios de usuarios');
select test.assert((select count(*) > 0 from public.audit_log where entity = 'machines'), 'auditoría registra alta de equipos');
select test.assert((select count(*) >= 12 from public.audit_log where entity = 'machine_incidents'), 'auditoría registra apertura y evaluación de incidentes');
select test.assert((select count(*) > 0 from public.audit_log where entity = 'instruments' and entity_id = 'WIM-T002'), 'auditoría registra edición de instrumental');
select test.logout();

-- anon no accede a nada
set local role anon;
select test.expect_error($$select * from public.instruments$$, 'permission denied');
select test.expect_error($$select public.register_movement('X', gen_random_uuid())$$, 'permission denied');
select test.expect_error($$select public.start_cycle(gen_random_uuid(), array['X'], '1', 10)$$, 'permission denied');
select test.expect_error($$select public.open_incident(gen_random_uuid(), 'other', 'anon')$$, 'permission denied');
select test.expect_error($$select public.resolve_incident(gen_random_uuid(), 'operational', 'anon')$$, 'permission denied');
select test.expect_error($$select public.release_held_box('X', true)$$, 'permission denied');
select test.expect_error($$select * from public.machine_incidents$$, 'permission denied');
reset role;

-- el registro de incidentes no se borra
select test.expect_error($$delete from public.machine_incidents$$, 'IMMUTABLE_HISTORY');

rollback;
\echo ===== TODAS LAS PRUEBAS PASARON =====
