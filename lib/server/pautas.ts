import 'server-only';
import { randomBytes } from 'node:crypto';
import { q } from './db';
import { hashTexto } from './cripto';
import { ErrorMeta, graph, metaDisponible } from './meta';
import { revisarCuentaMeta } from './sync';
import { ErrorValidacion, leerConfig } from './repo';
import type { UsuarioSesion } from './auth';
import {
  anuncioMeta, campanaMeta, checklist, conjuntoMeta, creativoMeta, diarioPauta, EDITABLES, limpiarSpec, validarSpec,
  type EstadoPauta, type PautaSpec,
} from '../pauta';

/* =========================================================================
 * PAUTAS: borrador → revisión → aprobación → creación en Meta (en pausa) → activación.
 *
 * Candados para que nada gaste sin aprobación:
 *  1. Solo se crea en Meta lo aprobado, y se comprueba que no cambió desde la aprobación (huella).
 *  2. La campaña se crea en PAUSA. Encenderla es un paso aparte.
 *  3. Aprobar y activar no los puede hacer quien creó la pauta (salvo que lo permitas en Configuración).
 *  4. Antes de aprobar y de activar se revisa el espacio libre del tope diario de la cuenta.
 *  5. Todo queda en la bitácora: quién, cuándo y qué.
 * ========================================================================= */

export interface MetaPauta {
  imagenHash?: string;
  videoId?: string;
  miniatura?: string;
  creativoId?: string;
  campanaId?: string;
  conjuntoId?: string;
  anuncioId?: string;
  revision?: { at: string; anuncio: string; campana: string; avisos: string[] };
}

export interface Pauta {
  id: string;
  clienteId: string | null;
  cuentaId: string | null;
  estado: EstadoPauta;
  spec: PautaSpec;
  version: number;
  creadoPor: string | null;
  creadoPorNombre: string;
  creado: string;
  actualizado: string;
  aprobadoPor: string | null;
  aprobadoPorNombre: string;
  aprobado: string | null;
  aprobadoChecks: Record<string, boolean> | null;
  vigente: boolean; // la aprobación corresponde a lo que hay ahora
  activadoPor: string | null;
  activadoPorNombre: string;
  activado: string | null;
  meta: MetaPauta;
  error: string | null;
}

export interface Evento { at: string; usuario: string; accion: string; nota: string }

/** JSON con llaves ordenadas: Postgres (JSONB) no conserva el orden y la huella debe ser estable. */
function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${canonico((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}
export const huella = (s: PautaSpec) => hashTexto(canonico(s));

const SELECT = `
  SELECT p.*, uc.nombre AS creado_nombre, uc.correo AS creado_correo, ua.nombre AS aprobado_nombre, ua.correo AS aprobado_correo,
         uv.nombre AS activado_nombre, uv.correo AS activado_correo
    FROM pautas p
    LEFT JOIN usuarios uc ON uc.id = p.creado_por
    LEFT JOIN usuarios ua ON ua.id = p.aprobado_por
    LEFT JOIN usuarios uv ON uv.id = p.activado_por`;

type Fila = Record<string, unknown>;
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const nom = (n: unknown, c: unknown) => String(n || c || '');

function aPauta(r: Fila): Pauta {
  const spec = limpiarSpec(r.spec);
  return {
    id: String(r.id), clienteId: (r.cliente_id as string) ?? null, cuentaId: (r.cuenta_id as string) ?? null,
    estado: r.estado as EstadoPauta, spec, version: Number(r.version),
    creadoPor: (r.creado_por as string) ?? null, creadoPorNombre: nom(r.creado_nombre, r.creado_correo), creado: iso(r.creado)!, actualizado: iso(r.actualizado)!,
    aprobadoPor: (r.aprobado_por as string) ?? null, aprobadoPorNombre: nom(r.aprobado_nombre, r.aprobado_correo), aprobado: iso(r.aprobado),
    aprobadoChecks: (r.aprobado_checks as Record<string, boolean>) ?? null,
    vigente: !!r.aprobado_hash && r.aprobado_hash === huella(spec),
    activadoPor: (r.activado_por as string) ?? null, activadoPorNombre: nom(r.activado_nombre, r.activado_correo), activado: iso(r.activado),
    meta: (r.meta as MetaPauta) ?? {}, error: (r.error as string) ?? null,
  };
}

export async function listarPautas(): Promise<Pauta[]> {
  return (await q<Fila>(`${SELECT} ORDER BY p.actualizado DESC LIMIT 500`)).map(aPauta);
}

export async function leerPauta(id: string): Promise<{ pauta: Pauta; eventos: Evento[] }> {
  const [r] = await q<Fila>(`${SELECT} WHERE p.id = $1`, [id]);
  if (!r) throw new ErrorValidacion('La pauta no existe.');
  const ev = await q<{ at: Date; usuario: string; accion: string; nota: string }>('SELECT at, usuario, accion, nota FROM pauta_eventos WHERE pauta_id = $1 ORDER BY at, id', [id]);
  return { pauta: aPauta(r), eventos: ev.map((e) => ({ at: new Date(e.at).toISOString(), usuario: e.usuario, accion: e.accion, nota: e.nota })) };
}

async function registrar(pautaId: string, u: UsuarioSesion | null, accion: string, nota = '', datos?: unknown) {
  await q('INSERT INTO pauta_eventos (pauta_id, usuario_id, usuario, accion, nota, datos) VALUES ($1,$2,$3,$4,$5,$6)',
    [pautaId, u?.id ?? null, u ? u.nombre || u.correo : 'Sistema', accion, nota.slice(0, 2000), datos == null ? null : JSON.stringify(datos)]);
}

/** Cambia de estado solo si está en uno de los esperados (evita dobles clics y carreras entre dos personas). */
async function mover(id: string, desde: EstadoPauta[], a: EstadoPauta, extra = '', params: unknown[] = []): Promise<Fila> {
  const [r] = await q<Fila>(
    `UPDATE pautas SET estado = $2, actualizado = now()${extra ? `, ${extra}` : ''} WHERE id = $1 AND estado = ANY($3) RETURNING *`,
    [id, a, desde, ...params],
  );
  if (!r) throw new ErrorValidacion('La pauta cambió mientras tanto (otra persona la movió). Recarga la página.');
  return r;
}

/* ---------- Guardar ---------- */

export async function guardarPauta(id: string | null, crudo: unknown, u: UsuarioSesion): Promise<string> {
  const spec = limpiarSpec(crudo);
  if (spec.clienteId) {
    const [c] = await q('SELECT id FROM clientes WHERE id = $1', [spec.clienteId]);
    if (!c) throw new ErrorValidacion('El cliente no existe.');
  }
  if (!id) {
    const nuevo = `pa-${randomBytes(6).toString('hex')}`;
    await q('INSERT INTO pautas (id, cliente_id, cuenta_id, spec, creado_por) VALUES ($1,$2,$3,$4,$5)', [nuevo, spec.clienteId || null, spec.cuentaId || null, spec, u.id]);
    await registrar(nuevo, u, 'Creó el borrador');
    return nuevo;
  }
  const [r] = await q<{ estado: EstadoPauta; spec: PautaSpec; aprobado_hash: string | null }>('SELECT estado, spec, aprobado_hash FROM pautas WHERE id = $1', [id]);
  if (!r) throw new ErrorValidacion('La pauta no existe.');
  if (!EDITABLES.includes(r.estado)) throw new ErrorValidacion('Esta pauta ya se creó en Meta o se canceló: ya no se puede editar. Duplícala para hacer otra.');
  if (huella(limpiarSpec(r.spec)) === huella(spec)) return id; // sin cambios
  // Cualquier cambio anula la aprobación y la regresa a borrador.
  const regresa = r.estado === 'en_revision' || r.estado === 'aprobada';
  await q(
    `UPDATE pautas SET spec = $2, cliente_id = $3, cuenta_id = $4, version = version + 1, actualizado = now(),
       estado = CASE WHEN estado IN ('en_revision','aprobada') THEN 'borrador' ELSE estado END,
       aprobado_por = NULL, aprobado = NULL, aprobado_hash = NULL, aprobado_checks = NULL
     WHERE id = $1 AND estado = ANY($5)`,
    [id, spec, spec.clienteId || null, spec.cuentaId || null, EDITABLES],
  );
  await registrar(id, u, 'Editó la pauta', regresa ? `Regresó a borrador: ${r.estado === 'aprobada' ? 'se anuló la aprobación' : 'se sacó de revisión'} porque cambió.` : '');
  return id;
}

/* ---------- Topes ---------- */

export async function revisarCupo(s: PautaSpec, refrescar = false): Promise<{ cabe: boolean; mensaje: string }> {
  if (refrescar && (await metaDisponible())) await revisarCuentaMeta(s.cuentaId).catch(() => {});
  const [c] = await q<{ nombre: string; limite_diario: string | null; comprometido_diario: string; estado: string; moneda: string }>(
    'SELECT nombre, limite_diario, comprometido_diario, estado, moneda FROM cuentas WHERE id = $1', [s.cuentaId]);
  const diario = diarioPauta(s);
  const f = (x: number) => `$${x.toLocaleString('es-MX', { maximumFractionDigits: 0 })}`;
  if (!c) return { cabe: false, mensaje: 'La cuenta no está dada de alta en "Cuentas y topes".' };
  if (c.estado !== 'activa') return { cabe: false, mensaje: `La cuenta ${c.nombre} está ${c.estado}.` };
  if (c.limite_diario == null) return { cabe: false, mensaje: `La cuenta ${c.nombre} no tiene tope diario capturado: no se puede comprobar si cabe ${f(diario)}/día.` };
  const libre = Math.max(Number(c.limite_diario) - Number(c.comprometido_diario), 0);
  if (libre < diario) return { cabe: false, mensaje: `No cabe en ${c.nombre}: quedan ${f(libre)} libres al día y esta pauta necesita ${f(diario)}.` };
  return { cabe: true, mensaje: `Cabe en ${c.nombre}: usa ${f(diario)} de ${f(libre)} libres al día.` };
}

/* ---------- Acciones ---------- */

export type Accion = 'enviar' | 'aprobar' | 'pedir_cambios' | 'publicar' | 'activar' | 'pausar' | 'cancelar' | 'reabrir' | 'duplicar' | 'estado_meta';

interface Extra { nota?: string; checks?: Record<string, boolean>; forzar?: boolean }

async function puedeSegundaPersona(p: Pauta, u: UsuarioSesion, que: string) {
  if (p.creadoPor !== u.id) return;
  const cfg = await leerConfig();
  if (!cfg.aprobarPropias) throw new ErrorValidacion(`No puedes ${que} una pauta que tú creaste: tiene que hacerlo otra persona del equipo. (Si trabajas solo, permítelo en Configuración.)`);
}

export async function accionPauta(id: string, accion: Accion, u: UsuarioSesion, x: Extra = {}): Promise<{ id: string; aviso?: string }> {
  const { pauta: p } = await leerPauta(id);
  const s = p.spec;
  const nota = (x.nota ?? '').trim();

  switch (accion) {
    case 'enviar': {
      const errs = validarSpec(s);
      if (errs.length) throw new ErrorValidacion(`Falta corregir: ${errs.join(' ')}`);
      await mover(id, ['borrador', 'cambios'], 'en_revision');
      await registrar(id, u, 'Envió a revisión', nota);
      return { id };
    }

    case 'pedir_cambios': {
      if (!nota) throw new ErrorValidacion('Escribe qué hay que cambiar.');
      await mover(id, ['en_revision', 'aprobada'], 'cambios', 'aprobado_por = NULL, aprobado = NULL, aprobado_hash = NULL, aprobado_checks = NULL');
      await registrar(id, u, 'Pidió cambios', nota);
      return { id };
    }

    case 'aprobar': {
      await puedeSegundaPersona(p, u, 'aprobar');
      const errs = validarSpec(s);
      if (errs.length) throw new ErrorValidacion(`No se puede aprobar: ${errs.join(' ')}`);
      const faltan = checklist(s).filter((c) => !x.checks?.[c.id]);
      if (faltan.length) throw new ErrorValidacion(`Confirma todos los puntos de la revisión (faltan ${faltan.length}).`);
      const cupo = await revisarCupo(s);
      if (!cupo.cabe && !(x.forzar && nota)) throw new ErrorValidacion(`${cupo.mensaje} Si de todos modos quieres aprobarla, marca "aprobar aunque no quepa" y explica por qué.`);
      await mover(id, ['en_revision'], 'aprobada', 'aprobado_por = $4, aprobado = now(), aprobado_hash = $5, aprobado_checks = $6', [u.id, huella(s), JSON.stringify(x.checks)]);
      await registrar(id, u, 'Aprobó', [cupo.cabe ? '' : `Aprobada aunque no cabe: ${cupo.mensaje}`, nota].filter(Boolean).join(' — '), { huella: huella(s), checks: x.checks });
      return { id };
    }

    case 'publicar': {
      if (!p.vigente) throw new ErrorValidacion('La aprobación no corresponde a la versión actual. Envíala otra vez a revisión.');
      if (!(await metaDisponible())) throw new ErrorValidacion('Meta no está conectado. Ve a Configuración → Conexiones.');
      // Si una publicación anterior se quedó a medias (la función se cortó), se puede retomar después de 6 min.
      const [r] = await q<Fila>(
        `UPDATE pautas SET estado = 'publicando', error = NULL, actualizado = now()
          WHERE id = $1 AND (estado IN ('aprobada','error') OR (estado = 'publicando' AND actualizado < now() - interval '6 minutes')) RETURNING id`, [id]);
      if (!r) throw new ErrorValidacion('Esta pauta no está lista para crearse en Meta (o ya se está creando).');
      await registrar(id, u, 'Empezó a crear en Meta');
      try {
        await crearEnMeta(p);
        await q("UPDATE pautas SET estado = 'en_pausa', actualizado = now() WHERE id = $1", [id]);
        const { pauta: lista } = await leerPauta(id);
        if (lista.meta.anuncioId && s.clienteId) {
          // El anuncio queda asignado al cliente desde ya (para sus reportes).
          await q(`INSERT INTO asignaciones (anuncio_id, cliente_id, fecha) VALUES ($1,$2,now()) ON CONFLICT (anuncio_id) DO UPDATE SET cliente_id = $2, fecha = now()`, [lista.meta.anuncioId, s.clienteId]);
        }
        await registrar(id, u, 'Creó en Meta (en pausa)', `Campaña ${lista.meta.campanaId}, conjunto ${lista.meta.conjuntoId}, anuncio ${lista.meta.anuncioId}.`);
        await estadoEnMeta(id).catch(() => {});
        return { id };
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await q("UPDATE pautas SET estado = 'error', error = $2, actualizado = now() WHERE id = $1", [id, msg.slice(0, 1000)]);
        await registrar(id, u, 'Falló al crear en Meta', msg);
        throw e instanceof ErrorMeta ? new ErrorValidacion(msg) : e;
      }
    }

    case 'activar': {
      await puedeSegundaPersona(p, u, 'activar');
      if (!p.vigente) throw new ErrorValidacion('La aprobación no corresponde a la versión actual.');
      if (!p.meta.campanaId) throw new ErrorValidacion('La campaña no existe en Meta.');
      const cupo = await revisarCupo(s, true);
      if (!cupo.cabe && !(x.forzar && nota)) throw new ErrorValidacion(`${cupo.mensaje} Si de todos modos quieres activarla, marca "activar aunque no quepa" y explica por qué.`);
      await mover(id, ['en_pausa'], 'activa', 'activado_por = $4, activado = now()', [u.id]);
      try {
        await graph('POST', p.meta.campanaId, { status: 'ACTIVE' });
      } catch (e) {
        await q("UPDATE pautas SET estado = 'en_pausa', activado_por = NULL, activado = NULL WHERE id = $1", [id]);
        throw e instanceof ErrorMeta ? new ErrorValidacion(e.message) : e;
      }
      await registrar(id, u, 'Activó la campaña (empieza a gastar)', [cupo.cabe ? '' : `Activada aunque no cabe: ${cupo.mensaje}`, nota].filter(Boolean).join(' — '));
      await estadoEnMeta(id).catch(() => {});
      return { id, aviso: cupo.mensaje };
    }

    case 'pausar': {
      if (!p.meta.campanaId) throw new ErrorValidacion('La campaña no existe en Meta.');
      await graph('POST', p.meta.campanaId, { status: 'PAUSED' }).catch((e) => { throw e instanceof ErrorMeta ? new ErrorValidacion(e.message) : e; });
      await mover(id, ['activa'], 'en_pausa');
      await registrar(id, u, 'Pausó la campaña', nota);
      return { id };
    }

    case 'cancelar': {
      if (['borrador', 'cambios', 'en_revision', 'aprobada'].includes(p.estado)) {
        await mover(id, ['borrador', 'cambios', 'en_revision', 'aprobada'], 'cancelada');
      } else if (p.estado === 'en_pausa' || p.estado === 'error') {
        await borrarDeMeta(p);
        await mover(id, ['en_pausa', 'error'], 'cancelada');
      } else throw new ErrorValidacion('Primero pausa la campaña.');
      await registrar(id, u, 'Canceló', nota);
      return { id };
    }

    case 'reabrir': {
      // Para corregir algo que Meta rechazó: borra lo creado (nunca se activó) y regresa a borrador.
      if (p.estado !== 'error' && p.estado !== 'en_pausa' && p.estado !== 'cancelada') throw new ErrorValidacion('Solo se puede reabrir una pauta con error, en pausa o cancelada.');
      if (p.estado !== 'cancelada') await borrarDeMeta(p);
      await mover(id, ['error', 'en_pausa', 'cancelada'], 'borrador', `meta = '{}', error = NULL, aprobado_por = NULL, aprobado = NULL, aprobado_hash = NULL, aprobado_checks = NULL`);
      await registrar(id, u, 'Reabrió como borrador', nota || 'Se borró de Meta lo que se había creado (nunca se activó).');
      return { id };
    }

    case 'duplicar': {
      const nuevo = await guardarPauta(null, { ...s, nombre: `${s.nombre} (copia)` }, u);
      await registrar(nuevo, u, 'Duplicada', `Desde ${id}`);
      return { id: nuevo };
    }

    case 'estado_meta': {
      await estadoEnMeta(id);
      return { id };
    }
  }
  throw new ErrorValidacion('Acción desconocida.');
}

/* ---------- Meta ---------- */

class Pendiente extends ErrorValidacion {}

async function crearEnMeta(p: Pauta) {
  const s = p.spec;
  const act = `act_${s.cuentaId}`;
  const m: MetaPauta = { ...p.meta };
  const guardar = () => q('UPDATE pautas SET meta = $2, actualizado = now() WHERE id = $1', [p.id, JSON.stringify(m)]);

  // 1) Recursos: imagen o video
  if (s.creativo.tipo === 'imagen' && !m.imagenHash) {
    const [a] = await q<{ bytes: Buffer; nombre: string }>('SELECT bytes, nombre FROM pauta_archivos WHERE id = $1', [s.creativo.archivoId]);
    if (!a) throw new ErrorValidacion('No encuentro la imagen subida. Vuelve a subirla.');
    const r = await graph<{ images: Record<string, { hash: string }> }>('POST', `${act}/adimages`, { bytes: Buffer.from(a.bytes).toString('base64'), name: a.nombre || 'imagen' });
    m.imagenHash = Object.values(r.images)[0]?.hash;
    if (!m.imagenHash) throw new ErrorValidacion('Meta no devolvió el hash de la imagen.');
    await guardar();
  }
  if (s.creativo.tipo === 'video') {
    if (!m.videoId) {
      const r = await graph<{ id: string }>('POST', `${act}/advideos`, { file_url: s.creativo.videoUrl, name: s.nombre });
      m.videoId = r.id;
      await guardar();
    }
    if (!m.miniatura) {
      // Meta procesa el video; esperamos hasta ~2 min. Si tarda más, se retoma con "Crear en Meta" otra vez.
      const limite = Date.now() + 120_000;
      for (;;) {
        const v = await graph<{ status?: { video_status?: string; processing_phase?: { status?: string; errors?: { message?: string }[] } } }>('GET', m.videoId!, { fields: 'status' });
        const st = v.status?.video_status;
        if (st === 'ready') break;
        if (st === 'error') throw new ErrorValidacion(`Meta no pudo procesar el video: ${v.status?.processing_phase?.errors?.[0]?.message ?? 'revisa que la URL sea pública y el formato MP4/MOV'}.`);
        if (Date.now() > limite) throw new Pendiente('El video sigue procesándose en Meta. Espera unos minutos y da clic otra vez en "Crear en Meta": se retoma donde se quedó.');
        await new Promise((ok) => setTimeout(ok, 5000));
      }
      const t = await graph<{ data: { uri: string; is_preferred?: boolean }[] }>('GET', `${m.videoId}/thumbnails`, { fields: 'uri,is_preferred' });
      m.miniatura = (t.data.find((x) => x.is_preferred) ?? t.data[0])?.uri;
      if (!m.miniatura) throw new ErrorValidacion('Meta no generó la miniatura del video todavía. Reintenta en unos minutos.');
      await guardar();
    }
  }

  // 2) Creativo (si falla aquí, todavía no existe ninguna campaña)
  if (!m.creativoId) {
    m.creativoId = (await graph<{ id: string }>('POST', `${act}/adcreatives`, creativoMeta(s, m))).id;
    await guardar();
  }
  // 3) Campaña (en pausa), conjunto y anuncio
  if (!m.campanaId) {
    m.campanaId = (await graph<{ id: string }>('POST', `${act}/campaigns`, campanaMeta(s))).id;
    await guardar();
  }
  if (!m.conjuntoId) {
    m.conjuntoId = (await graph<{ id: string }>('POST', `${act}/adsets`, conjuntoMeta(s, m.campanaId))).id;
    await guardar();
  }
  if (!m.anuncioId) {
    m.anuncioId = (await graph<{ id: string }>('POST', `${act}/ads`, anuncioMeta(s, m.conjuntoId, m.creativoId))).id;
    await guardar();
  }
}

async function borrarDeMeta(p: Pauta) {
  if (!p.meta.campanaId) return;
  try {
    // Seguridad: nunca borrar algo que esté gastando.
    const c = await graph<{ effective_status?: string }>('GET', p.meta.campanaId, { fields: 'effective_status' });
    if (c.effective_status === 'ACTIVE') throw new ErrorValidacion('La campaña está activa en Meta. Páusala primero.');
    await graph('DELETE', p.meta.campanaId);
  } catch (e) {
    if (e instanceof ErrorMeta && e.codigo === 100) return; // ya no existe
    throw e instanceof ErrorMeta ? new ErrorValidacion(e.message) : e;
  }
}

/** Lee de Meta cómo va la revisión del anuncio y lo guarda. */
export async function estadoEnMeta(id: string) {
  const { pauta: p } = await leerPauta(id);
  if (!p.meta.anuncioId || !p.meta.campanaId) return;
  type Problema = { error_message?: string; error_summary?: string };
  const ad = await graph<{ effective_status?: string; ad_review_feedback?: { global?: Record<string, string> }; issues_info?: Problema[] }>(
    'GET', p.meta.anuncioId, { fields: 'effective_status,ad_review_feedback,issues_info' });
  const camp = await graph<{ effective_status?: string; issues_info?: Problema[] }>('GET', p.meta.campanaId, { fields: 'effective_status,issues_info' });
  const avisos = [
    ...Object.entries(ad.ad_review_feedback?.global ?? {}).map(([k, v]) => `${k}: ${v}`),
    ...[...(ad.issues_info ?? []), ...(camp.issues_info ?? [])].map((i) => i.error_message || i.error_summary || '').filter(Boolean),
  ];
  const m: MetaPauta = { ...p.meta, revision: { at: new Date().toISOString(), anuncio: ad.effective_status ?? '', campana: camp.effective_status ?? '', avisos } };
  await q('UPDATE pautas SET meta = $2 WHERE id = $1', [id, JSON.stringify(m)]);
  // Si alguien la apagó o prendió desde Ads Manager, lo reflejamos.
  if (p.estado === 'activa' && camp.effective_status === 'PAUSED') await q("UPDATE pautas SET estado = 'en_pausa' WHERE id = $1 AND estado = 'activa'", [id]);
}

/** Vista previa oficial de Meta (iframes de facebook.com que caducan; por eso se piden al momento). */
export async function vistaPrevia(id: string): Promise<{ formato: string; src: string }[]> {
  const { pauta: p } = await leerPauta(id);
  if (!p.meta.anuncioId) return [];
  const formatos = ['MOBILE_FEED_STANDARD', 'INSTAGRAM_STANDARD', 'INSTAGRAM_REELS'];
  const out: { formato: string; src: string }[] = [];
  for (const f of formatos) {
    try {
      const r = await graph<{ data: { body: string }[] }>('GET', `${p.meta.anuncioId}/previews`, { ad_format: f });
      const src = r.data?.[0]?.body?.match(/src="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&');
      if (src && /^https:\/\/(www|business)\.facebook\.com\//.test(src)) out.push({ formato: f, src });
    } catch { /* ese formato no aplica a este anuncio */ }
  }
  return out;
}

/* ---------- Archivos (imágenes) ---------- */

const MAX_IMAGEN = 4 * 1024 * 1024; // Vercel acepta ~4.5 MB por petición

export async function guardarImagen(f: File): Promise<string> {
  if (f.size > MAX_IMAGEN) throw new ErrorValidacion('La imagen pesa más de 4 MB. Exporta una versión más ligera (JPG calidad 85 suele bastar).');
  const b = Buffer.from(await f.arrayBuffer());
  const jpg = b[0] === 0xff && b[1] === 0xd8;
  const png = b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!jpg && !png) throw new ErrorValidacion('Solo imágenes JPG o PNG.');
  const id = `img-${randomBytes(8).toString('hex')}`;
  await q('INSERT INTO pauta_archivos (id, nombre, tipo, bytes) VALUES ($1,$2,$3,$4)', [id, f.name.slice(0, 120), jpg ? 'image/jpeg' : 'image/png', b]);
  return id;
}

export async function leerImagen(id: string): Promise<{ tipo: string; bytes: Buffer } | null> {
  const [r] = await q<{ tipo: string; bytes: Buffer }>('SELECT tipo, bytes FROM pauta_archivos WHERE id = $1', [id]);
  return r ?? null;
}

/** Último "Pagado por" y página usados con este cliente (para llenar el formulario). */
export async function ultimosDatosCliente(clienteId: string) {
  const [r] = await q<{ spec: PautaSpec }>("SELECT spec FROM pautas WHERE cliente_id = $1 AND estado <> 'cancelada' ORDER BY actualizado DESC LIMIT 1", [clienteId]);
  if (!r) return null;
  const s = limpiarSpec(r.spec);
  return { pagadoPor: s.pagadoPor, politico: s.politico, paginaId: s.paginaId, paginaNombre: s.paginaNombre, instagramId: s.instagramId, cuentaId: s.cuentaId };
}
