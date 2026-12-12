-- WiMed · equipos iniciales de cada centro: 3 autoclaves, 2 lavadoras y 1 STERRAD.
-- Son datos (no estructura). Es idempotente: no duplica equipos con el mismo nombre en el centro.
insert into public.machines (center_id, name, type)
select c.id, v.name, v.type::public.machine_type
from public.centers c
cross join (values
  ('Autoclave 01', 'autoclave'), ('Autoclave 02', 'autoclave'), ('Autoclave 03', 'autoclave'),
  ('Lavadora 01', 'washer'), ('Lavadora 02', 'washer'),
  ('STERRAD', 'peroxide')
) as v(name, type)
where not exists (
  select 1 from public.machines m where m.center_id = c.id and lower(m.name) = lower(v.name)
);
