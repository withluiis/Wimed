-- Primer administrador. Pasos:
--  1) Regístrate en la app con tu correo (queda "pendiente").
--  2) Ejecuta esto en el SQL Editor de Supabase (cambia el correo):
update public.profiles
   set role = 'admin', status = 'active', approved_at = now()
 where email = 'TU_CORREO@dominio.cl';
-- A partir de ahí apruebas al resto desde la app: Administración → Usuarios.
