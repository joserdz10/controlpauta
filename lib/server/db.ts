import 'server-only';
import { Pool, type PoolClient } from 'pg';
import { CONFIG_INICIAL, CUENTAS_INICIALES, PLANTILLAS_INICIALES } from '../defaults';

/**
 * Conexión a Postgres (Neon en producción). Usa DATABASE_URL, que Vercel crea al conectar Neon.
 * Un pool pequeño basta: cada función de Vercel atiende pocas peticiones a la vez.
 */
const g = globalThis as unknown as { __pool?: Pool; __esquema?: Promise<void> };

function url(): string {
  const u = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!u) throw new Error('Falta DATABASE_URL. Conecta la base de datos Neon al proyecto en Vercel (Storage).');
  return u;
}

export function pool(): Pool {
  if (!g.__pool) {
    const u = url();
    const local = /localhost|127\.0\.0\.1/.test(u);
    g.__pool = new Pool({ connectionString: u, max: 3, ssl: local ? undefined : { rejectUnauthorized: false }, idleTimeoutMillis: 10_000 });
  }
  return g.__pool;
}

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  await esquema();
  const r = await pool().query(text, params);
  return r.rows as T[];
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await esquema();
  const c = await pool().connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

const SQL_ESQUEMA = `
CREATE TABLE IF NOT EXISTS cuentas (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL, moneda TEXT NOT NULL DEFAULT 'MXN',
  limite_diario NUMERIC, origen_limite TEXT NOT NULL DEFAULT 'manual',
  comprometido_diario NUMERIC NOT NULL DEFAULT 0, comprometido_origen TEXT NOT NULL DEFAULT 'manual',
  gasto_hoy NUMERIC NOT NULL DEFAULT 0, estado TEXT NOT NULL DEFAULT 'activa', notas TEXT,
  actualizado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS clientes (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL, contacto TEXT NOT NULL DEFAULT '', telefono TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3d5afe', activo BOOLEAN NOT NULL DEFAULT true,
  cuentas JSONB NOT NULL DEFAULT '[]', reglas JSONB NOT NULL DEFAULT '[]',
  plantilla TEXT NOT NULL DEFAULT 'p-video', notas TEXT, creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY, cliente_id TEXT REFERENCES clientes(id) ON DELETE CASCADE,
  rol TEXT NOT NULL CHECK (rol IN ('admin','cliente')), nombre TEXT NOT NULL DEFAULT '',
  correo TEXT NOT NULL UNIQUE, hash TEXT, activo BOOLEAN NOT NULL DEFAULT true,
  ultimo_acceso TIMESTAMPTZ, creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS asignaciones (
  anuncio_id TEXT PRIMARY KEY, cliente_id TEXT REFERENCES clientes(id) ON DELETE CASCADE, fecha TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS anuncios (periodo TEXT NOT NULL, id TEXT NOT NULL, datos JSONB NOT NULL, PRIMARY KEY (periodo, id));
CREATE TABLE IF NOT EXISTS detalles (periodo TEXT NOT NULL, id TEXT NOT NULL, datos JSONB NOT NULL, PRIMARY KEY (periodo, id));
CREATE TABLE IF NOT EXISTS plantillas (id TEXT PRIMARY KEY, datos JSONB NOT NULL);
CREATE TABLE IF NOT EXISTS config (id INT PRIMARY KEY DEFAULT 1, datos JSONB NOT NULL);
CREATE TABLE IF NOT EXISTS paginas (id TEXT PRIMARY KEY, nombre TEXT NOT NULL DEFAULT '');
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS oculta BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS windsor_visto TIMESTAMPTZ;
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS meta_ok BOOLEAN;
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS meta_error TEXT;
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS meta_revisado TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS monitoreos (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL, cliente_id TEXT REFERENCES clientes(id) ON DELETE SET NULL,
  anuncios JSONB NOT NULL DEFAULT '[]', notas TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS segmentos (periodo TEXT NOT NULL, id TEXT NOT NULL, datos JSONB NOT NULL, PRIMARY KEY (periodo, id));
CREATE TABLE IF NOT EXISTS sync_log (periodo TEXT PRIMARY KEY, at TIMESTAMPTZ, ok BOOLEAN NOT NULL DEFAULT false, mensaje TEXT NOT NULL DEFAULT '', filas INT NOT NULL DEFAULT 0);
-- Conexión con Meta por inicio de sesión (token cifrado; una sola fila).
CREATE TABLE IF NOT EXISTS meta_conexion (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1), token TEXT NOT NULL, meta_usuario_id TEXT NOT NULL DEFAULT '', nombre TEXT NOT NULL DEFAULT '',
  expira TIMESTAMPTZ, conectado_por TEXT, conectado TIMESTAMPTZ NOT NULL DEFAULT now(), permisos JSONB NOT NULL DEFAULT '[]'
);
-- Pautas creadas desde la plataforma, con su revisión y lo que se creó en Meta.
CREATE TABLE IF NOT EXISTS pautas (
  id TEXT PRIMARY KEY, cliente_id TEXT REFERENCES clientes(id) ON DELETE SET NULL, cuenta_id TEXT,
  estado TEXT NOT NULL DEFAULT 'borrador', spec JSONB NOT NULL, version INT NOT NULL DEFAULT 1,
  creado_por TEXT, creado TIMESTAMPTZ NOT NULL DEFAULT now(), actualizado TIMESTAMPTZ NOT NULL DEFAULT now(),
  aprobado_por TEXT, aprobado TIMESTAMPTZ, aprobado_hash TEXT, aprobado_checks JSONB,
  activado_por TEXT, activado TIMESTAMPTZ,
  meta JSONB NOT NULL DEFAULT '{}', error TEXT
);
CREATE INDEX IF NOT EXISTS pautas_estado ON pautas (estado, actualizado DESC);
CREATE TABLE IF NOT EXISTS pauta_eventos (
  id BIGSERIAL PRIMARY KEY, pauta_id TEXT NOT NULL REFERENCES pautas(id) ON DELETE CASCADE,
  at TIMESTAMPTZ NOT NULL DEFAULT now(), usuario_id TEXT, usuario TEXT NOT NULL DEFAULT '', accion TEXT NOT NULL, nota TEXT NOT NULL DEFAULT '', datos JSONB
);
CREATE INDEX IF NOT EXISTS pauta_eventos_pauta ON pauta_eventos (pauta_id, at);
CREATE TABLE IF NOT EXISTS pauta_archivos (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL DEFAULT '', tipo TEXT NOT NULL, bytes BYTEA NOT NULL, creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

/** Crea las tablas (si faltan) y los datos iniciales. Corre una vez por arranque del servidor. */
export function esquema(): Promise<void> {
  if (!g.__esquema) {
    g.__esquema = (async () => {
      const c = await pool().connect();
      try {
        await c.query('SELECT pg_advisory_lock(7240311)');
        await c.query(SQL_ESQUEMA);
        for (const p of PLANTILLAS_INICIALES) {
          await c.query('INSERT INTO plantillas (id, datos) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [p.id, p]);
        }
        await c.query('INSERT INTO config (id, datos) VALUES (1, $1) ON CONFLICT (id) DO NOTHING', [CONFIG_INICIAL]);
        for (const cu of CUENTAS_INICIALES) {
          await c.query('INSERT INTO cuentas (id, nombre) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [cu.id, cu.nombre]);
        }
      } finally {
        await c.query('SELECT pg_advisory_unlock(7240311)').catch(() => {});
        c.release();
      }
    })().catch((e) => {
      g.__esquema = undefined; // reintenta en la siguiente petición
      throw e;
    });
  }
  return g.__esquema;
}
