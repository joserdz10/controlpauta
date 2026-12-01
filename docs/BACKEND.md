# Plan del backend (segunda etapa)

El frontend ya está listo y funciona con datos de ejemplo guardados en el navegador (`lib/store.tsx`).
Para hacerlo real, se cambia cada acción del store por una llamada a estos endpoints. Las pantallas no cambian.

## Lo que se necesita del dueño

| Dato / acceso | Para qué |
|---|---|
| `WINDSOR_API_KEY` | Bajar anuncios, desglose edad/sexo, video y calidad |
| Token de **usuario del sistema** de Meta (`ads_read`) en las 6 cuentas | Límite de gasto diario y presupuestos activos |
| Base de datos Postgres (Neon o Supabase) → `DATABASE_URL` | Guardar todo lo que se captura |
| `AUTH_SECRET` | Firmar sesiones |
| Servicio de correo (Resend) → `RESEND_API_KEY` | Invitaciones y recuperación de contraseña |
| Lista de clientes + reglas | Carga inicial |

## Tablas (salen de `lib/tipos.ts`)

- `cuentas` (id, nombre, moneda, limite_diario, origen_limite, comprometido_diario, gasto_hoy, estado, notas)
- `clientes` (id, nombre, contacto, telefono, color, activo, plantilla_reporte, notas)
- `cliente_cuentas` (cliente_id, cuenta_id)
- `reglas` (id, cliente_id, tipo, valor)
- `usuarios` (id, cliente_id NULL = admin, nombre, correo único, hash_contrasena, activo, rol)
- `asignaciones` (anuncio_id PK, cliente_id NULL = ignorado, fecha, usuario)
- `anuncios` (id, nombre, campana, conjunto, cuenta_id, pagina, objetivo, estado, enlace, actualizado)
- `metricas_diarias` (anuncio_id, fecha, edad, sexo, gasto, impresiones, alcance, clics, resultados, thruplays, p25…p100, …) → permite cualquier periodo
- `plantillas` (id, nombre, metrica_principal, secciones[])
- `config` (una fila)

## Endpoints

| Método | Ruta | Quién | Reemplaza en el store |
|---|---|---|---|
| POST | `/api/auth/login` · `/api/auth/logout` · `/api/auth/invitar` · `/api/auth/restablecer` | todos | login demo |
| GET/POST/PUT/DELETE | `/api/clientes` | admin | `guardarCliente`, `borrarCliente` |
| GET | `/api/anuncios?periodo=` | admin | lista de anuncios |
| POST | `/api/asignaciones` `{anuncioIds, clienteId}` · DELETE `/api/asignaciones/:id` | admin | `asignar`, `quitarAsignacion` |
| GET/PUT | `/api/cuentas` | admin | `guardarCuenta` |
| POST | `/api/planificador` | admin | `recomendarCuentas` (misma función de `lib/logica.ts`) |
| GET | `/api/reportes/:clienteId?periodo=` | admin o ese cliente | reporte |
| GET/PUT | `/api/plantillas`, `/api/config` | admin | `guardarPlantilla`, `guardarConfig` |

**Regla de seguridad:** en `/api/reportes` el cliente sale de la sesión, nunca de la URL. El servidor aplica
`resolverAnuncio` (de `lib/logica.ts`) y solo devuelve los anuncios de ese cliente.

## Tareas programadas (Vercel Cron)

1. **Diaria (hora de Configuración):** baja de Windsor los últimos 3 días a nivel anuncio × edad × sexo y los guarda en `metricas_diarias` (se re-escriben porque Meta ajusta cifras).
2. **Cada hora:** lee de Meta `adtrust_dsl` (límite diario), `spend_cap`, `amount_spent`, presupuestos de campañas/conjuntos activos → recalcula `comprometido_diario` y `gasto_hoy`.
3. **Alertas:** anuncios nuevos sin cliente, cuenta arriba del 85% de su tope.
