# Pautas · Plataforma

Panel para administrar clientes, asignar anuncios, controlar los topes de gasto de cada cuenta, decidir dónde pautar y generar reportes. Cada cliente entra con su usuario y solo ve sus anuncios.

## Cómo funciona

- **Datos:** cada madrugada (3:00 a. m. CDMX) el sistema baja de Windsor los anuncios de los periodos 7, 14, 30 y 90 días y "este mes", con su desglose por edad y sexo, video y calidad. También se puede actualizar a mano con el botón **Actualizar ahora**.
- **Base de datos:** Postgres (Neon). Las tablas se crean solas la primera vez.
- **Accesos:** el administrador entra con `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Tú asignas usuario y contraseña a cada cliente desde su ficha.
- **Seguridad:** el servidor decide qué anuncios ve cada cliente (según sus reglas y asignaciones). Las contraseñas se guardan cifradas y la sesión dura 12 h.
- **Meta (opcional):** con `META_ACCESS_TOKEN` se leen solos el límite diario de cada cuenta, los presupuestos activos, el gasto de hoy y los nombres de las páginas. Sin el token, esos datos se capturan a mano en **Cuentas y topes**.

## Puesta en marcha en Vercel

1. **Storage → Create Database → Neon → Connect** al proyecto (crea `DATABASE_URL`).
2. **Settings → Environment Variables**: agrega las de `.env.example`.
3. **Deployments → Redeploy** (para que tome las variables).
4. Entra a tu dirección `/login` con `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
5. Da clic en **Actualizar ahora** (la primera vez tarda 1–3 min).
6. Da de alta a tus clientes, sus reglas y sus usuarios.

## Probar en tu computadora

Necesitas Node 20+ y un Postgres.

```bash
cp .env.example .env.local   # y llénalo
npm install
npm run dev
```

## Estructura

| Carpeta / archivo | Qué es |
|---|---|
| `app/admin/*` | Pantallas del panel |
| `app/portal` | Lo que ve el cliente |
| `app/api/*` | Servidor: login, datos, guardado, sincronización, cron |
| `lib/server/db.ts` | Conexión y tablas |
| `lib/server/sync.ts` | Windsor y Meta |
| `lib/server/repo.ts` | Lectura y guardado con validaciones |
| `lib/logica.ts` | Reglas de asignación, totales y recomendación de cuentas |
| `vercel.json` | Horario de la actualización diaria |
