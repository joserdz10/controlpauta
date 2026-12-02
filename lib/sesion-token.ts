/** Cookie de sesión firmada (sirve en el middleware y en el servidor). */
import { SignJWT, jwtVerify } from 'jose';

export const COOKIE = 'pautas_sesion';
const HORAS = 12;

function secreto(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error('Falta AUTH_SECRET (mínimo 32 caracteres) en las variables de entorno.');
  return new TextEncoder().encode(s);
}

export interface Token { uid: string; rol: 'admin' | 'cliente' }

export async function crearToken(t: Token): Promise<string> {
  return new SignJWT({ uid: t.uid, rol: t.rol })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${HORAS}h`)
    .sign(secreto());
}

export async function leerToken(token: string | undefined): Promise<Token | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secreto());
    if (typeof payload.uid !== 'string' || (payload.rol !== 'admin' && payload.rol !== 'cliente')) return null;
    return { uid: payload.uid, rol: payload.rol };
  } catch {
    return null;
  }
}

export const opcionesCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: HORAS * 3600,
};
