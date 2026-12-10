import 'server-only';
import bcrypt from 'bcryptjs';
import { q, tx } from './db';
import type { Monitoreo, Anuncio, BaseDatos, Cliente, Configuracion, CuentaPublicitaria, DetalleAnuncio, EstadoSync, Pagina, Periodo, PlantillaReporte } from '../tipos';
import { PERIODOS } from '../defaults';

const num = (v: unknown) => (v == null ? null : Number(v));
export { metaDisponible as metaConfigurado } from './meta';
import { metaDisponible } from './meta';
export const windsorConfigurado = () => !!process.env.WINDSOR_API_KEY;

/* ---------- Lectura ---------- */

export async function leerCuentas(): Promise<CuentaPublicitaria[]> {
  const rows = await q<Record<string, unknown>>('SELECT * FROM cuentas ORDER BY nombre');
  return rows.map((r) => ({
    id: String(r.id), nombre: String(r.nombre), moneda: String(r.moneda),
    limiteDiario: num(r.limite_diario), origenLimite: r.origen_limite as CuentaPublicitaria['origenLimite'],
    comprometidoDiario: Number(r.comprometido_diario) || 0, comprometidoOrigen: r.comprometido_origen as CuentaPublicitaria['comprometidoOrigen'], gastoHoy: Number(r.gasto_hoy) || 0,
    estado: r.estado as CuentaPublicitaria['estado'], notas: (r.notas as string) ?? undefined,
    windsorVisto: r.windsor_visto ? new Date(r.windsor_visto as string).toISOString() : null,
    metaOk: r.meta_ok == null ? null : Boolean(r.meta_ok), metaError: (r.meta_error as string) ?? null, oculta: Boolean(r.oculta),
  }));
}

export async function leerClientes(): Promise<Cliente[]> {
  const cs = await q<Record<string, unknown>>('SELECT * FROM clientes ORDER BY nombre');
  const us = await q<Record<string, unknown>>("SELECT id, cliente_id, nombre, correo, activo, hash IS NOT NULL AS tiene FROM usuarios WHERE rol = 'cliente' ORDER BY creado");
  return cs.map((c) => ({
    id: String(c.id), nombre: String(c.nombre), contacto: String(c.contacto), telefono: String(c.telefono), color: String(c.color),
    activo: Boolean(c.activo), cuentas: (c.cuentas as string[]) ?? [], reglas: (c.reglas as Cliente['reglas']) ?? [],
    plantillaReporte: String(c.plantilla), notas: (c.notas as string) ?? '',
    usuarios: us.filter((u) => u.cliente_id === c.id).map((u) => ({ id: String(u.id), nombre: String(u.nombre), correo: String(u.correo), activo: Boolean(u.activo), tieneContrasena: Boolean(u.tiene) })),
  }));
}

export async function leerAnuncios(periodo: Periodo): Promise<Anuncio[]> {
  const rows = await q<{ datos: Anuncio }>('SELECT datos FROM anuncios WHERE periodo = $1', [periodo]);
  const paginas = await leerPaginas();
  const nombre = new Map(paginas.filter((p) => p.nombre).map((p) => [p.id, p.nombre]));
  return rows.map((r) => ({ ...r.datos, pagina: (r.datos.paginaId && nombre.get(r.datos.paginaId)) || r.datos.pagina }));
}

export async function leerDetalles(periodo: Periodo, ids?: string[]): Promise<Record<string, DetalleAnuncio>> {
  const rows = ids
    ? await q<{ id: string; datos: DetalleAnuncio }>('SELECT id, datos FROM detalles WHERE periodo = $1 AND id = ANY($2)', [periodo, ids])
    : await q<{ id: string; datos: DetalleAnuncio }>('SELECT id, datos FROM detalles WHERE periodo = $1', [periodo]);
  return Object.fromEntries(rows.map((r) => [r.id, r.datos]));
}

export async function leerPaginas(): Promise<Pagina[]> {
  return q<Pagina>('SELECT id, nombre FROM paginas ORDER BY nombre, id');
}

export async function leerConfig(): Promise<Configuracion> {
  const [r] = await q<{ datos: Configuracion }>('SELECT datos FROM config WHERE id = 1');
  return { ...r.datos, windsorConectado: windsorConfigurado(), metaConectado: await metaDisponible() };
}

export async function leerPlantillas(): Promise<PlantillaReporte[]> {
  const rows = await q<{ datos: PlantillaReporte }>('SELECT datos FROM plantillas ORDER BY id');
  return rows.map((r) => r.datos);
}

export async function leerEstadoSync(): Promise<EstadoSync[]> {
  const rows = await q<{ periodo: Periodo; at: Date | null; ok: boolean; mensaje: string; filas: number }>('SELECT * FROM sync_log');
  return (Object.keys(PERIODOS) as Periodo[]).map((p) => {
    const r = rows.find((x) => x.periodo === p);
    return { periodo: p, at: r?.at ? new Date(r.at).toISOString() : null, ok: r?.ok ?? false, mensaje: r?.mensaje ?? 'Aún no se sincroniza', filas: r?.filas ?? 0 };
  });
}

export async function leerBase(periodo: Periodo): Promise<BaseDatos> {
  const [cuentas, clientes, anuncios, asignaciones, plantillas, config, paginas, monitoreos] = await Promise.all([
    leerCuentas(), leerClientes(), leerAnuncios(periodo),
    q<{ anuncio_id: string; cliente_id: string | null; fecha: Date }>('SELECT * FROM asignaciones'),
    leerPlantillas(), leerConfig(), leerPaginas(), leerMonitoreos(),
  ]);
  return {
    cuentas, clientes, anuncios, plantillas, config, paginas, monitoreos,
    asignaciones: asignaciones.map((a) => ({ anuncioId: a.anuncio_id, clienteId: a.cliente_id, fecha: new Date(a.fecha).toISOString() })),
  };
}

/* ---------- Escritura ---------- */

const ID_OK = /^[a-zA-Z0-9_-]{1,64}$/;
const CORREO_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export class ErrorValidacion extends Error {}

export async function guardarCliente(c: Cliente): Promise<void> {
  if (!ID_OK.test(c.id)) throw new ErrorValidacion('ID de cliente inválido.');
  if (!c.nombre?.trim()) throw new ErrorValidacion('El cliente necesita nombre.');
  const reglas = (c.reglas ?? []).filter((r) => r.valor?.trim()).map((r) => ({ id: String(r.id), tipo: r.tipo, valor: r.valor.trim().slice(0, 200) }));
  if (!reglas.length) throw new ErrorValidacion('Agrega al menos una regla para reconocer sus anuncios.');
  if (reglas.some((r) => !['prefijo', 'contiene', 'pagina', 'campana'].includes(r.tipo))) throw new ErrorValidacion('Tipo de regla inválido.');
  const usuarios = (c.usuarios ?? []).map((u) => ({ ...u, correo: u.correo.trim().toLowerCase() }));
  for (const u of usuarios) {
    if (!ID_OK.test(u.id)) throw new ErrorValidacion('ID de usuario inválido.');
    if (!CORREO_OK.test(u.correo)) throw new ErrorValidacion(`Correo inválido: ${u.correo || '(vacío)'}`);
    if (u.contrasena && u.contrasena.length < 8) throw new ErrorValidacion(`La contraseña de ${u.correo} debe tener al menos 8 caracteres.`);
  }
  if (new Set(usuarios.map((u) => u.correo)).size !== usuarios.length) throw new ErrorValidacion('Hay correos repetidos.');

  await tx(async (db) => {
    await db.query(
      `INSERT INTO clientes (id, nombre, contacto, telefono, color, activo, cuentas, reglas, plantilla, notas)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET nombre=$2, contacto=$3, telefono=$4, color=$5, activo=$6, cuentas=$7, reglas=$8, plantilla=$9, notas=$10`,
      [c.id, c.nombre.trim(), c.contacto ?? '', c.telefono ?? '', /^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : '#3d5afe', !!c.activo,
        JSON.stringify((c.cuentas ?? []).map(String)), JSON.stringify(reglas), c.plantillaReporte || 'p-video', c.notas ?? ''],
    );
    // Usuarios: los que ya no están se borran; los nuevos necesitan contraseña.
    const ids = usuarios.map((u) => u.id);
    await db.query("DELETE FROM usuarios WHERE cliente_id = $1 AND rol = 'cliente' AND NOT (id = ANY($2))", [c.id, ids]);
    for (const u of usuarios) {
      const { rows } = await db.query('SELECT id, cliente_id, rol FROM usuarios WHERE id = $1 OR correo = $2', [u.id, u.correo]);
      const otro = rows.find((r) => r.id !== u.id);
      if (otro) throw new ErrorValidacion(`El correo ${u.correo} ya lo usa otro usuario.`);
      const existe = rows.find((r) => r.id === u.id);
      if (existe && existe.cliente_id !== c.id) throw new ErrorValidacion('Usuario inválido.');
      const hash = u.contrasena ? await bcrypt.hash(u.contrasena, 10) : null;
      if (!existe) {
        if (!hash) throw new ErrorValidacion(`Ponle contraseña al usuario nuevo ${u.correo}.`);
        await db.query("INSERT INTO usuarios (id, cliente_id, rol, nombre, correo, hash, activo) VALUES ($1,$2,'cliente',$3,$4,$5,$6)", [u.id, c.id, u.nombre ?? '', u.correo, hash, !!u.activo]);
      } else {
        await db.query('UPDATE usuarios SET nombre=$2, correo=$3, activo=$4, hash=COALESCE($5, hash) WHERE id=$1', [u.id, u.nombre ?? '', u.correo, !!u.activo, hash]);
      }
    }
  });
}

export async function borrarCliente(id: string) {
  await q('DELETE FROM clientes WHERE id = $1', [id]);
}

export async function asignar(ids: string[], clienteId: string | null) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000) throw new ErrorValidacion('Selecciona anuncios.');
  if (clienteId) {
    const [c] = await q('SELECT id FROM clientes WHERE id = $1', [clienteId]);
    if (!c) throw new ErrorValidacion('Cliente no existe.');
  }
  await q(
    `INSERT INTO asignaciones (anuncio_id, cliente_id, fecha) SELECT x, $2, now() FROM unnest($1::text[]) x
     ON CONFLICT (anuncio_id) DO UPDATE SET cliente_id = EXCLUDED.cliente_id, fecha = now()`,
    [ids.map(String), clienteId],
  );
}

export async function quitarAsignaciones(ids: string[]) {
  await q('DELETE FROM asignaciones WHERE anuncio_id = ANY($1)', [ids.map(String)]);
}

export async function guardarCuenta(c: CuentaPublicitaria) {
  const limite = c.limiteDiario == null || c.limiteDiario === ('' as unknown) ? null : Number(c.limiteDiario);
  if (limite != null && (!Number.isFinite(limite) || limite < 0)) throw new ErrorValidacion('Límite inválido.');
  if (!['activa', 'restringida', 'deshabilitada'].includes(c.estado)) throw new ErrorValidacion('Estado inválido.');
  const origen = c.origenLimite === 'meta' && (await metaDisponible()) ? 'meta' : 'manual';
  await q(
    `UPDATE cuentas SET limite_diario = CASE WHEN $3 = 'meta' THEN limite_diario ELSE $2 END, origen_limite = $3,
       comprometido_diario = CASE WHEN comprometido_origen IN ('meta','windsor') THEN comprometido_diario ELSE $4 END,
       estado = $5, notas = $6, actualizado = now() WHERE id = $1`,
    [c.id, limite, origen, Math.max(Number(c.comprometidoDiario) || 0, 0), c.estado, c.notas ?? ''],
  );
}

export async function guardarPlantilla(p: PlantillaReporte) {
  if (!ID_OK.test(p.id) || !p.nombre?.trim()) throw new ErrorValidacion('Formato inválido.');
  const limpia: PlantillaReporte = { id: p.id, nombre: p.nombre.trim(), metricaPrincipal: p.metricaPrincipal, secciones: p.secciones };
  await q('INSERT INTO plantillas (id, datos) VALUES ($1,$2) ON CONFLICT (id) DO UPDATE SET datos = $2', [p.id, limpia]);
}

export async function guardarConfig(c: Partial<Configuracion>) {
  const actual = await leerConfig();
  const nuevo = {
    agencia: (c.agencia ?? actual.agencia).slice(0, 80),
    colorMarca: /^#[0-9a-fA-F]{6}$/.test(c.colorMarca ?? '') ? c.colorMarca : actual.colorMarca,
    convencionNombres: (c.convencionNombres ?? actual.convencionNombres).slice(0, 200),
    sincronizacionHora: actual.sincronizacionHora,
    aprobarPropias: typeof c.aprobarPropias === 'boolean' ? c.aprobarPropias : !!actual.aprobarPropias,
  };
  await q('UPDATE config SET datos = $1 WHERE id = 1', [nuevo]);
}

export async function guardarPaginas(ps: Pagina[]) {
  for (const p of ps) await q('INSERT INTO paginas (id, nombre) VALUES ($1,$2) ON CONFLICT (id) DO UPDATE SET nombre = $2', [String(p.id), (p.nombre ?? '').slice(0, 120)]);
}

/* ---------- Alta de cuentas ---------- */

export function normalizarCuentaId(v: unknown): string | null {
  const id = String(v ?? '').trim().replace(/^act_/i, '');
  return /^\d{5,25}$/.test(id) ? id : null;
}

export async function agregarCuenta(idCrudo: unknown, nombre: unknown): Promise<{ id: string; nueva: boolean }> {
  const id = normalizarCuentaId(idCrudo);
  if (!id) throw new ErrorValidacion('El ID de la cuenta debe ser solo números (puedes pegarlo con o sin "act_").');
  const nom = String(nombre ?? '').trim().slice(0, 120) || `Cuenta ${id}`;
  const [ya] = await q<{ oculta: boolean }>('SELECT oculta FROM cuentas WHERE id = $1', [id]);
  if (ya) {
    await q('UPDATE cuentas SET oculta = false, nombre = CASE WHEN $2 <> \'\' THEN $2 ELSE nombre END WHERE id = $1', [id, String(nombre ?? '').trim().slice(0, 120)]);
    return { id, nueva: false };
  }
  await q('INSERT INTO cuentas (id, nombre) VALUES ($1, $2)', [id, nom]);
  return { id, nueva: true };
}

export async function ocultarCuenta(id: string, oculta: boolean) {
  await q('UPDATE cuentas SET oculta = $2 WHERE id = $1', [id, oculta]);
}

/* ---------- Monitoreos ---------- */

export async function leerMonitoreos(): Promise<Monitoreo[]> {
  const rows = await q<{ id: string; nombre: string; cliente_id: string | null; anuncios: string[]; notas: string; creado: Date }>('SELECT * FROM monitoreos ORDER BY creado DESC');
  return rows.map((r) => ({ id: r.id, nombre: r.nombre, clienteId: r.cliente_id, anuncios: r.anuncios ?? [], notas: r.notas, creado: new Date(r.creado).toISOString() }));
}

export async function guardarMonitoreo(m: Monitoreo) {
  if (!ID_OK.test(m.id)) throw new ErrorValidacion('ID inválido.');
  if (!m.nombre?.trim()) throw new ErrorValidacion('Ponle nombre al monitoreo.');
  const anuncios = Array.from(new Set((m.anuncios ?? []).map(String).filter((x) => /^\d{3,30}$/.test(x))));
  if (!anuncios.length) throw new ErrorValidacion('Selecciona al menos un anuncio.');
  if (anuncios.length > 500) throw new ErrorValidacion('Máximo 500 anuncios por monitoreo.');
  if (m.clienteId) {
    const [c] = await q('SELECT id FROM clientes WHERE id = $1', [m.clienteId]);
    if (!c) throw new ErrorValidacion('Cliente no existe.');
  }
  await q(
    `INSERT INTO monitoreos (id, nombre, cliente_id, anuncios, notas) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (id) DO UPDATE SET nombre = $2, cliente_id = $3, anuncios = $4, notas = $5`,
    [m.id, m.nombre.trim().slice(0, 120), m.clienteId || null, JSON.stringify(anuncios), (m.notas ?? '').slice(0, 1000)],
  );
}

export async function borrarMonitoreo(id: string) {
  await q('DELETE FROM monitoreos WHERE id = $1', [id]);
}

/* ---------- Equipo (administradores) ---------- */

export interface Admin { id: string; nombre: string; correo: string; activo: boolean; ultimoAcceso: string | null; contrasena?: string }

export async function leerAdmins(): Promise<Admin[]> {
  const rows = await q<{ id: string; nombre: string; correo: string; activo: boolean; ultimo_acceso: Date | null }>("SELECT id, nombre, correo, activo, ultimo_acceso FROM usuarios WHERE rol = 'admin' ORDER BY creado");
  return rows.map((r) => ({ id: r.id, nombre: r.nombre, correo: r.correo, activo: r.activo, ultimoAcceso: r.ultimo_acceso ? new Date(r.ultimo_acceso).toISOString() : null }));
}

export async function guardarAdmin(a: Admin, yo: string) {
  if (!ID_OK.test(a.id)) throw new ErrorValidacion('ID inválido.');
  const correo = (a.correo ?? '').trim().toLowerCase();
  if (!CORREO_OK.test(correo)) throw new ErrorValidacion('Correo inválido.');
  if (a.contrasena && a.contrasena.length < 8) throw new ErrorValidacion('La contraseña debe tener al menos 8 caracteres.');
  if (a.id === yo && !a.activo) throw new ErrorValidacion('No puedes desactivarte a ti mismo.');
  const [otro] = await q<{ id: string }>('SELECT id FROM usuarios WHERE correo = $1 AND id <> $2', [correo, a.id]);
  if (otro) throw new ErrorValidacion(`El correo ${correo} ya lo usa otro usuario.`);
  const [existe] = await q<{ rol: string }>('SELECT rol FROM usuarios WHERE id = $1', [a.id]);
  if (existe && existe.rol !== 'admin') throw new ErrorValidacion('Usuario inválido.');
  const hash = a.contrasena ? await bcrypt.hash(a.contrasena, 10) : null;
  if (!existe) {
    if (!hash) throw new ErrorValidacion('Ponle contraseña al nuevo administrador.');
    await q("INSERT INTO usuarios (id, rol, nombre, correo, hash, activo) VALUES ($1, 'admin', $2, $3, $4, $5)", [a.id, (a.nombre ?? '').slice(0, 80), correo, hash, a.activo !== false]);
  } else {
    await q('UPDATE usuarios SET nombre = $2, correo = $3, activo = $4, hash = COALESCE($5, hash) WHERE id = $1', [a.id, (a.nombre ?? '').slice(0, 80), correo, a.activo !== false, hash]);
  }
}

export async function borrarAdmin(id: string, yo: string) {
  if (id === yo) throw new ErrorValidacion('No puedes borrarte a ti mismo.');
  const [{ n }] = await q<{ n: string }>("SELECT count(*) AS n FROM usuarios WHERE rol = 'admin' AND activo AND id <> $1", [id]);
  if (Number(n) < 1) throw new ErrorValidacion('Debe quedar al menos un administrador activo.');
  await q("DELETE FROM usuarios WHERE id = $1 AND rol = 'admin'", [id]);
}
