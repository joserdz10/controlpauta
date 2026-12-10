# Pautas · Plataforma

Panel para administrar clientes, asignar anuncios, controlar los topes de gasto de cada cuenta, decidir dónde pautar y generar reportes. Cada cliente entra con su usuario y solo ve sus anuncios.

## Cómo funciona

- **Datos:** cada madrugada (3:00 a. m. CDMX) el sistema baja de Windsor los anuncios de los periodos 7, 14, 30 y 90 días y "este mes", con su desglose por edad y sexo, video y calidad. También se puede actualizar a mano con el botón **Actualizar ahora**.
- **Base de datos:** Postgres (Neon). Las tablas se crean solas la primera vez.
- **Accesos:** el administrador entra con `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Tú asignas usuario y contraseña a cada cliente desde su ficha.
- **Seguridad:** el servidor decide qué anuncios ve cada cliente (según sus reglas y asignaciones). Las contraseñas se guardan cifradas y la sesión dura 12 h.
- **Meta:** alguien del equipo conecta su usuario de Facebook en **Configuración → Conexiones** (no hace falta usuario del sistema). Con eso se leen solos el límite diario de cada cuenta, los presupuestos activos, el gasto de hoy y los nombres de las páginas, y se pueden **crear pautas**. Sin conexión, los topes se capturan a mano en **Cuentas y topes**.
- **Crear y aprobar pautas:** ver la sección de abajo.

## Puesta en marcha en Vercel

1. **Storage → Create Database → Neon → Connect** al proyecto (crea `DATABASE_URL`).
2. **Settings → Environment Variables**: agrega las de `.env.example`.
3. **Deployments → Redeploy** (para que tome las variables).
4. Entra a tu dirección `/login` con `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
5. Da clic en **Actualizar ahora** (la primera vez tarda 1–3 min).
6. Da de alta a tus clientes, sus reglas y sus usuarios.

## Conectar Meta (sin usuario del sistema)

La plataforma usa el acceso de una persona: lo que esa persona puede hacer en Ads Manager, la plataforma lo puede hacer por ella. El token dura ~60 días; la plataforma avisa 10 días antes para reconectar.

1. En **developers.facebook.com** crea una app (tipo *Empresa* u *Otro*) y agrégale **API de marketing** e **Inicio de sesión con Facebook** (o *para empresas*).
2. En *Inicio de sesión con Facebook → Configuración*, en **URI de redireccionamiento de OAuth válidos** pon: `https://TU-DOMINIO/api/meta/callback`.
3. Deja la app en **modo desarrollo** y agrega como *Administrador* o *Evaluador* (Roles de la app) a la persona que va a conectar. Así no necesitas revisión de la app.
   - Si la app es de tipo Empresa, crea una *configuración* de Facebook Login para empresas con los permisos `ads_management`, `ads_read`, `business_management`, `pages_show_list`, `pages_read_engagement` y pon su ID en `META_LOGIN_CONFIG_ID`.
4. En Vercel agrega `META_APP_ID`, `META_APP_SECRET` y `APP_URL` → **Redeploy**.
5. En la plataforma: **Configuración → Conexiones → Conectar con Facebook**.

La persona que conecta necesita: rol de **anunciante** (o administrador) en cada cuenta publicitaria, permiso de **anuncios** en cada página y, para anuncios políticos, su **autorización de Meta para anuncios sobre temas sociales, elecciones o política** en México, con el descargo “Pagado por” aprobado y vinculado a la cuenta publicitaria. Nada de esto requiere ser administrador del portafolio.

## Crear y aprobar pautas

**Pauta → Crear y aprobar.** Flujo:

1. **Borrador:** cliente, objetivo (alcance, ThruPlay, interacción, tráfico), presupuesto total o diario, fechas (fin obligatorio), cuenta sugerida por el planificador de topes, página e Instagram, categoría política con “Pagado por”, segmentación (edad, sexo, estados/ciudades, intereses, plataformas) y creativo (video por URL, imagen o publicación existente).
2. **Revisión:** otra persona confirma la lista de verificación (más puntos si es política) y aprueba o pide cambios. Si no cabe en el tope, solo se aprueba con justificación. Cualquier edición posterior anula la aprobación.
3. **Crear en Meta (en pausa):** se crean creativo, campaña (en pausa), conjunto y anuncio. Si algo falla, se reintenta sin duplicar. Meta revisa el anuncio y se ve la vista previa oficial.
4. **Activar:** otra persona (no quien la creó) enciende la campaña. Antes se vuelve a leer el tope de la cuenta en Meta.

Todo queda en la **bitácora** de cada pauta. Si trabajas solo, permite aprobar tus propias pautas en **Configuración → Aprobación de pautas**.

Detalles para anuncios políticos: la campaña se crea con la categoría especial `ISSUES_ELECTIONS_POLITICS` y país `MX`, y el anuncio con `authorization_category` = `POLITICAL` (o `POLITICAL_WITH_DIGITALLY_CREATED_MEDIA` si marcas que usa medios alterados digitalmente). La API no deja escribir el texto del “Pagado por”: Meta usa el descargo aprobado y vinculado a la cuenta; la plataforma lo registra para que quien revisa confirme que es el correcto.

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
| `lib/server/sync.ts` | Windsor y lectura de topes en Meta |
| `lib/server/meta.ts` | Conexión con Meta (inicio de sesión, token cifrado, llamadas) |
| `lib/pauta.ts` | Reglas de una pauta nueva y su traducción a la API de Meta |
| `lib/server/pautas.ts` | Flujo de revisión, aprobación, creación en Meta y activación |
| `lib/server/repo.ts` | Lectura y guardado con validaciones |
| `lib/logica.ts` | Reglas de asignación, totales y recomendación de cuentas |
| `vercel.json` | Horario de la actualización diaria |
