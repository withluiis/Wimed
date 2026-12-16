# WiMed web · Trazabilidad de instrumental quirúrgico

Aplicación web (computador y teléfono, instalable como app) para trazar cajas e instrumental:
área sucia → lavado → armado → equipos (autoclave/lavadora/peróxido) → central estéril → pabellón.
Incluye cajas de proveedores externos (cirugía en tránsito), escáner QR (cámara y pistola), historial
inmutable, corrección de movimientos, reproceso urgente y disponibilidad de equipos.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Supabase (Auth + Postgres + RLS + Realtime) · Vercel.
La app Android original queda intacta en la raíz del repositorio.

## Estructura

```
web/        Aplicación Next.js (se despliega en Vercel con "Root Directory = web")
supabase/
  migrations/  Esquema completo, RLS y funciones (RPC)
  seed/        Inventario real (349 cajas del CSV), equipos de ejemplo, primer administrador
  tests/       Pruebas del esquema (83 comprobaciones) con Postgres local
```

## Puesta en marcha (orden recomendado)

1. **Crea un proyecto Supabase NUEVO** para WiMed (no reutilices uno que ya tenga otra aplicación).
2. En *SQL Editor* ejecuta, en este orden:
   1. `supabase/migrations/20261211000000_wimed_core.sql`
   2. `supabase/migrations/20261211000100_fix_helper_search_path.sql`
   3. `supabase/seed/inventory_red_salud_temuco.sql` (349 cajas; idempotente)
   4. `supabase/migrations/20261211000200_restrict_signup_email_domain.sql` (solo correos `@redsalud.cl`)
   5. `supabase/migrations/20261211000300_cycle_timing.sql` (ciclos con número, duración y hora de término)
   6. `supabase/migrations/20261211000400_seed_default_machines.sql` (3 autoclaves, 2 lavadoras y 1 STERRAD; idempotente)
   7. `supabase/migrations/20261211000500_incidents.sql` (incidentes de equipo: bloqueo, retención de cajas y evaluación)
   8. `supabase/migrations/20261215000000_realtime_incidents.sql` (avisos de incidentes en vivo; idempotente)
3. En *Authentication → URL Configuration* agrega tu dominio de Vercel como *Site URL* y en *Redirect URLs*.
   Deja la confirmación de correo activada.
4. Regístrate en la app y luego ejecuta `supabase/seed/bootstrap_admin.sql` (cambia el correo) para
   quedar como **administrador**. Desde «Usuarios» apruebas al resto.
5. Variables de entorno (`web/.env.local` o Vercel → Settings → Environment Variables):
   `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. **Nunca uses la `service_role`.**
6. **Vercel:** importa el repositorio, *Root Directory* = `web`, framework Next.js. Deploy.

Local: `cd web && npm install && npm run dev` (http://localhost:3000).
Calidad: `npm run typecheck && npm run lint && npm run build`.

La cámara del teléfono solo funciona con **HTTPS** (Vercel ya lo da) o `localhost`.

## Seguridad (resumen)

- Autenticación con Supabase Auth; las cuentas nuevas quedan **pendientes** hasta que un administrador las apruebe
  (el cargo que pide la persona al registrarse no otorga permisos).
- Solo se pueden registrar correos de dominios autorizados (por defecto **@redsalud.cl**). Lo exige un trigger en la base
  de datos al registrarse y al cambiar el correo; para autorizar otro dominio:
  `insert into private.allowed_email_domains values ('otro.cl');`. La primera cuenta de administrador puede crearse con
  otro correo promoviéndola con `supabase/seed/bootstrap_admin.sql` (el filtro solo actúa en altas y cambios de correo).
- RLS en todas las tablas, aislamiento por centro (`center_id`), el rol `anon` no tiene acceso a nada.
- Todas las escrituras pasan por funciones `SECURITY DEFINER` con `search_path` fijo, que validan rol, etapa y datos.
- Historial **inmutable** (triggers): un error se corrige con un movimiento de corrección, no se borra.
- No se guardan datos de pacientes (los campos de nota avisan que no se escriban).
- Cabeceras de seguridad y `Permissions-Policy` en `next.config.ts`. Sin claves en el código.

## Cómo funciona el flujo

| Acción | Quién | Notas |
|---|---|---|
| Mover caja / escanear (cámara o pistola) / búsqueda manual | Todos los perfiles | Técnico, enfermería y pabellón solo pueden dejar cajas en pabellones, bodega estéril pabellón o área sucia |
| Marcar reproceso urgente | Todos | Se ve en el panel hasta que la caja vuelve a estar estéril |
| Corregir un movimiento | Personal de esterilización/admin siempre; los demás solo el suyo dentro de 30 min | Queda registrado como corrección |
| Equipos: registrar inicio de ciclo (número, programa, duración, cajas), confirmar resultado, mantención | Esterilización/admin | La hora de término se guarda en el servidor: la cuenta regresiva sigue aunque se cierre la app. Al cumplirse el tiempo el equipo queda «pendiente de confirmar» (amarillo) y **las cajas no se liberan solas**. Resultado OK de autoclave/peróxido → caja estéril con vencimiento; fallido → armado + urgente |
| Reportar un incidente de equipo (falla mecánica, indicador biológico/químico positivo, otro) | Esterilización/admin | El equipo queda **bloqueado** (no se pueden iniciar ciclos ni cambiarle el estado) hasta evaluarlo. Un ciclo fallido abre el incidente solo. Si se indica un ciclo terminado se **retienen** sus cajas que siguen en central estéril, bodega estéril o pabellón (`BOX_HELD` impide moverlas a esos destinos) |
| Evaluar un incidente | Esterilización/admin | Cada caja retenida se reprocesa (vuelve a armado, o a área sucia si estaba en pabellón, como urgente) o se libera con justificación escrita. Luego se cierra el incidente indicando si el equipo queda operativo, en mantención o fuera de servicio. Todo queda en el historial y la auditoría |
| Dejar una caja «En proceso» | Esterilización/admin | Siempre pasa por un equipo (`start_cycle`); `register_movement` rechaza ese destino con `MACHINE_REQUIRED` |
| Ingreso de proveedor, devolución, nueva caja, editar | Esterilización/admin | Cajas externas: `EXT-<CÓDIGO>-NNN` |
| Usuarios | Admin | |

## Supuestos a validar con el centro piloto

- Permisos por perfil y destinos permitidos (tabla de arriba).
- Secuencia del flujo y qué saltos exigen confirmación.
- Vigencia estéril de **30 días** (`centers.sterile_shelf_life_days`).
- Cantidad y tipo de equipos reales (los del seed son ejemplo). «Esterra» se modeló como esterilizador de peróxido.
- Las fechas de esterilización del CSV original (mayo–junio 2026) ya están vencidas: esas cajas aparecen como «Vencida».
- Pistola lectora: debe leer **QR (2D)**; si no, imprime también un código de barras o usa la búsqueda manual.
  Algunos teclados en otro idioma cambian el guion «-» al leer: prueba con la pistola real.

## Mejoras posibles

Importador CSV desde la interfaz, informes y estadísticas (tiempos por etapa, rotación), notificaciones push de urgentes,
modo sin conexión, detalle de piezas por caja (checklist de instrumental), firma/doble verificación en armado.

## Estado del proyecto Supabase «wimed» (sa-east-1)

Ya tiene aplicadas las dos migraciones y el inventario (349 cajas: 343 estériles con fecha vencida y 6 en revisión).
El CSV original traía una fila «TOTAL CAJAS INVENTARIADAS» que no es una caja; se excluyó.
Aviso esperado del linter de Supabase: 13 funciones `SECURITY DEFINER` ejecutables por usuarios con sesión.
Es intencional: son la API de la app y cada una valida rol y centro dentro de la función.
Si usas el correo por defecto de Supabase, tiene límites muy bajos de envío; para el piloto configura SMTP propio
o desactiva la confirmación de correo en *Authentication → Providers → Email*.
