-- Solo se permiten cuentas con correo de un dominio autorizado (por defecto redsalud.cl).
-- La base de datos es la autoridad: aplica al registrarse y al cambiar el correo.
-- Para autorizar otro dominio: insert into private.allowed_email_domains values ('otro.cl');
create table if not exists private.allowed_email_domains (
  domain text primary key check (domain = lower(domain) and domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$')
);
alter table private.allowed_email_domains enable row level security;
revoke all on private.allowed_email_domains from public, anon, authenticated;
insert into private.allowed_email_domains (domain) values ('redsalud.cl') on conflict do nothing;

create or replace function private.enforce_email_domain() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_domain text;
begin
  if new.email is null or new.email !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    raise exception 'EMAIL_DOMAIN_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  v_domain := lower(split_part(new.email, '@', 2));
  if not exists (select 1 from private.allowed_email_domains d where d.domain = v_domain) then
    raise exception 'EMAIL_DOMAIN_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.enforce_email_domain() from public, anon, authenticated;

drop trigger if exists enforce_email_domain_ins on auth.users;
create trigger enforce_email_domain_ins before insert on auth.users
  for each row execute function private.enforce_email_domain();

drop trigger if exists enforce_email_domain_upd on auth.users;
create trigger enforce_email_domain_upd before update on auth.users
  for each row when (new.email is distinct from old.email)
  execute function private.enforce_email_domain();
