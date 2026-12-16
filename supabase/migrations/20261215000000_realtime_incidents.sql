-- WiMed · Fase 3 · avisos de incidentes en vivo
-- Agrega machine_incidents a la publicación de Realtime para que el panel, «Equipos» y el
-- aviso de equipo bloqueado se actualicen al instante en todos los dispositivos.
-- Idempotente. Las políticas RLS de la tabla (lectura solo del propio centro) también rigen en Realtime.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'machine_incidents'
     ) then
    alter publication supabase_realtime add table public.machine_incidents;
  end if;
end $$;
