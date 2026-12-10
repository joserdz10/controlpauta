import 'server-only';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';

/**
 * Cifrado del token de Meta en la base (AES-256-GCM).
 * La llave sale de TOKEN_KEY o, si no existe, de AUTH_SECRET. Si cambias esa variable,
 * el token guardado deja de servir y hay que volver a conectar Meta (no se pierde nada más).
 */
function llave(): Buffer {
  const base = process.env.TOKEN_KEY || process.env.AUTH_SECRET;
  if (!base || base.length < 32) throw new Error('Falta TOKEN_KEY o AUTH_SECRET (mínimo 32 caracteres) para cifrar el token de Meta.');
  return createHash('sha256').update(`pautas:meta-token:${base}`).digest();
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', llave(), iv);
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), datos.toString('base64')].join('.');
}

export function descifrar(sobre: string): string {
  const [v, iv, tag, datos] = sobre.split('.');
  if (v !== 'v1' || !iv || !tag || !datos) throw new Error('Token guardado con formato desconocido.');
  const d = createDecipheriv('aes-256-gcm', llave(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(datos, 'base64')), d.final()]).toString('utf8');
}

/** appsecret_proof: Meta lo recomienda para que un token robado no sirva sin el secreto de la app. */
export function pruebaSecreto(token: string): string | null {
  const s = process.env.META_APP_SECRET;
  return s ? createHmac('sha256', s).update(token).digest('hex') : null;
}

export function hashTexto(texto: string): string {
  return createHash('sha256').update(texto).digest('hex');
}
