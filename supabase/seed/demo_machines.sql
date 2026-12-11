-- Equipos de EJEMPLO (cantidades a validar con el centro piloto). Opcional.
-- Alternativa: crearlos desde la app (Equipos → Agregar equipo) con las cantidades reales.
insert into public.machines (center_id, name, type) values
  ('RED_SALUD_TEMUCO', 'Autoclave 1', 'autoclave'),
  ('RED_SALUD_TEMUCO', 'Autoclave 2', 'autoclave'),
  ('RED_SALUD_TEMUCO', 'Autoclave 3', 'autoclave'),
  ('RED_SALUD_TEMUCO', 'Autoclave 4', 'autoclave'),
  ('RED_SALUD_TEMUCO', 'Lavadora 1', 'washer'),
  ('RED_SALUD_TEMUCO', 'Lavadora 2', 'washer'),
  ('RED_SALUD_TEMUCO', 'Esterilizador de peróxido 1', 'peroxide')
on conflict (center_id, name) do nothing;
