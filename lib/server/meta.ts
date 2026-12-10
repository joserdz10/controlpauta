import 'server-only';
import { q } from './db';
import { cifrar, descifrar, pruebaSecreto } from './cripto';

/**
 * ACCESO A LA API DE META
 *
 * Sin usuario del sistema, el acceso es el de una persona: alguien del equipo inicia sesión con Facebook
 * (botón "Conectar Meta" en Configuración) y la plataforma guarda, cifrado, su token de larga duración (~60 días).
 * La plataforma puede hacer exactamente lo que esa persona puede hacer en Ads Manager: si tiene rol de anunciante
 * en la cuenta publicitaria y permiso para anunciar con la página, puede crear campañas ahí.
 *
 * META_ACCESS_TOKEN (variable de Vercel) sigue funcionando y manda sobre el token conectado, por si algún día
 * consigues un usuario del sistema.
 */

export const VERSION = () => process.env.META_API_VERSION || 'v26.0';
const BASE = () => process.env.META_BASE_URL || 'https://graph.facebook.com';

export interface ConexionMeta {
  origen: 'variable' | 'conectado' | null;
  nombre: string | null;
  metaUsuarioId: string | null;
  expira: string | null;
  diasRestantes: number | null;
  conectadoPor: string | null;
  conectado: string | null;
  permisos: string[];
  appConfigurada: boolean;
}

export const appConfigurada = () => !!(process.env.META_APP_ID && process.env.META_APP_SECRET);

async function filaConexion() {
  const [r] = await q<{ token: string; meta_usuario_id: string; nombre: string; expira: Date | null; conectado_por: string | null; conectado: Date; permisos: string[] }>(
    'SELECT * FROM meta_conexion WHERE id = 1',
  );
  return r ?? null;
}

/** Token vigente: primero la variable de Vercel, luego el conectado con Facebook. */
export async function tokenMeta(): Promise<string | null> {
  if (process.env.META_ACCESS_TOKEN) return process.env.META_ACCESS_TOKEN;
  const r = await filaConexion();
  if (!r) return null;
  if (r.expira && new Date(r.expira).getTime() < Date.now()) return null;
  try { return descifrar(r.token); } catch { return null; }
}

export async function metaDisponible(): Promise<boolean> {
  return (await tokenMeta()) != null;
}

export async function estadoConexion(): Promise<ConexionMeta> {
  const base = { permisos: [] as string[], appConfigurada: appConfigurada() };
  if (process.env.META_ACCESS_TOKEN) {
    return { ...base, origen: 'variable', nombre: 'Token de la variable META_ACCESS_TOKEN', metaUsuarioId: null, expira: null, diasRestantes: null, conectadoPor: null, conectado: null };
  }
  const r = await filaConexion();
  if (!r) return { ...base, origen: null, nombre: null, metaUsuarioId: null, expira: null, diasRestantes: null, conectadoPor: null, conectado: null };
  const exp = r.expira ? new Date(r.expira) : null;
  return {
    ...base, origen: 'conectado', nombre: r.nombre, metaUsuarioId: r.meta_usuario_id, permisos: r.permisos ?? [],
    expira: exp?.toISOString() ?? null, diasRestantes: exp ? Math.floor((exp.getTime() - Date.now()) / 86400000) : null,
    conectadoPor: r.conectado_por, conectado: new Date(r.conectado).toISOString(),
  };
}

export async function guardarConexion(token: string, expiraEnSeg: number | null, quien: string) {
  const yo = await graphCon<{ id: string; name: string }>(token, 'GET', 'me', { fields: 'id,name' });
  const perms = await graphCon<{ data: { permission: string; status: string }[] }>(token, 'GET', 'me/permissions').catch(() => ({ data: [] }));
  const otorgados = perms.data.filter((p) => p.status === 'granted').map((p) => p.permission);
  const expira = expiraEnSeg ? new Date(Date.now() + expiraEnSeg * 1000) : null;
  await q(
    `INSERT INTO meta_conexion (id, token, meta_usuario_id, nombre, expira, conectado_por, conectado, permisos)
     VALUES (1, $1, $2, $3, $4, $5, now(), $6)
     ON CONFLICT (id) DO UPDATE SET token = $1, meta_usuario_id = $2, nombre = $3, expira = $4, conectado_por = $5, conectado = now(), permisos = $6`,
    [cifrar(token), yo.id, yo.name, expira, quien, JSON.stringify(otorgados)],
  );
  return { nombre: yo.name, permisos: otorgados };
}

export async function borrarConexion() {
  await q('DELETE FROM meta_conexion WHERE id = 1');
}

/* ---------- Llamadas ---------- */

export class ErrorMeta extends Error {
  constructor(msg: string, public codigo?: number, public subcodigo?: number, public detalle?: unknown) { super(msg); }
}

type Params = Record<string, string | number | boolean | object | undefined | null>;

function aTexto(v: unknown): string {
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

/** Llamada con un token dado (se usa también para validar uno recién obtenido). */
export async function graphCon<T>(token: string, metodo: 'GET' | 'POST' | 'DELETE', ruta: string, params: Params = {}): Promise<T> {
  const u = new URL(`${BASE()}/${VERSION()}/${ruta.replace(/^\//, '')}`);
  const cuerpo = new URLSearchParams();
  const destino = metodo === 'GET' ? u.searchParams : cuerpo;
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) destino.set(k, aTexto(v));
  const prueba = pruebaSecreto(token);
  if (prueba) destino.set('appsecret_proof', prueba);
  const res = await fetch(u, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(metodo === 'GET' ? {} : { 'Content-Type': 'application/x-www-form-urlencoded' }) },
    body: metodo === 'GET' ? undefined : cuerpo,
    cache: 'no-store',
    signal: AbortSignal.timeout(60_000),
  });
  const j = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number; error_subcode?: number; error_user_title?: string; error_user_msg?: string } };
  if (!res.ok || j.error) {
    const e = j.error ?? {};
    // error_user_msg suele ser el mensaje claro (en el idioma de la persona conectada).
    const texto = [e.error_user_title, e.error_user_msg || e.message].filter(Boolean).join(': ') || `HTTP ${res.status}`;
    if (e.code === 190) throw new ErrorMeta(`La conexión con Meta venció o se revocó. Vuelve a conectar en Configuración. (${texto})`, 190);
    throw new ErrorMeta(`Meta: ${texto}`, e.code, e.error_subcode, e);
  }
  return j;
}

/** Llamada con el token vigente. */
export async function graph<T>(metodo: 'GET' | 'POST' | 'DELETE', ruta: string, params: Params = {}): Promise<T> {
  const t = await tokenMeta();
  if (!t) throw new ErrorMeta('Meta no está conectado. Ve a Configuración → Conexiones → Conectar Meta.');
  return graphCon<T>(t, metodo, ruta, params);
}

export async function todas<T>(ruta: string, params: Params): Promise<T[]> {
  const out: T[] = [];
  let r = await graph<{ data: T[]; paging?: { cursors?: { after?: string }; next?: string } }>('GET', ruta, { ...params, limit: 200 });
  out.push(...r.data);
  for (let i = 0; i < 20 && r.paging?.next && r.paging.cursors?.after; i++) {
    r = await graph('GET', ruta, { ...params, limit: 200, after: r.paging.cursors.after });
    out.push(...r.data);
  }
  return out;
}

/* ---------- Inicio de sesión con Facebook ---------- */

export const COOKIE_ESTADO = 'pautas_meta_estado';
/** Debe estar registrada en la app de Meta (Inicio de sesión con Facebook → URI de redireccionamiento válidos). */
export const urlRetorno = (req: { nextUrl: { origin: string } }) => `${process.env.APP_URL?.replace(/\/$/, '') || req.nextUrl.origin}/api/meta/callback`;

/**
 * Permisos que se piden. Si tu app es de tipo "Empresa" (Facebook Login para empresas), define
 * META_LOGIN_CONFIG_ID con el ID de la configuración y estos permisos se eligen allá.
 */
export const PERMISOS = ['ads_management', 'ads_read', 'business_management', 'pages_show_list', 'pages_read_engagement'];

export function urlDialogo(redirect: string, estado: string): string {
  const u = new URL(`https://www.facebook.com/${VERSION()}/dialog/oauth`);
  u.searchParams.set('client_id', process.env.META_APP_ID!);
  u.searchParams.set('redirect_uri', redirect);
  u.searchParams.set('state', estado);
  u.searchParams.set('response_type', 'code');
  if (process.env.META_LOGIN_CONFIG_ID) u.searchParams.set('config_id', process.env.META_LOGIN_CONFIG_ID);
  else u.searchParams.set('scope', PERMISOS.join(','));
  return u.toString();
}

export async function canjearCodigo(codigo: string, redirect: string): Promise<{ token: string; expiraEnSeg: number | null }> {
  const llamar = async (params: Record<string, string>) => {
    const u = new URL(`${BASE()}/${VERSION()}/oauth/access_token`);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: { message?: string } };
    if (!r.ok || !j.access_token) throw new ErrorMeta(`Meta no entregó el token: ${j.error?.message ?? r.status}`);
    return j;
  };
  const id = process.env.META_APP_ID!, secreto = process.env.META_APP_SECRET!;
  const corto = await llamar({ client_id: id, client_secret: secreto, redirect_uri: redirect, code: codigo });
  // Token de larga duración (~60 días).
  const largo = await llamar({ grant_type: 'fb_exchange_token', client_id: id, client_secret: secreto, fb_exchange_token: corto.access_token! });
  return { token: largo.access_token!, expiraEnSeg: largo.expires_in ?? null };
}
