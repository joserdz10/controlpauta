import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { COOKIE, leerToken } from '../sesion-token';
import { q } from './db';

export interface UsuarioSesion {
  id: string;
  rol: 'admin' | 'cliente';
  clienteId: string | null;
  nombre: string;
  correo: string;
}

/** Usuario de la cookie, verificado contra la base (si lo desactivas, pierde acceso al instante). */
export async function usuarioActual(): Promise<UsuarioSesion | null> {
  const jar = await cookies();
  const s = await leerToken(jar.get(COOKIE)?.value);
  if (!s) return null;
  const [u] = await q<{ id: string; rol: 'admin' | 'cliente'; cliente_id: string | null; nombre: string; correo: string; activo: boolean; cliente_activo: boolean | null }>(
    `SELECT u.id, u.rol, u.cliente_id, u.nombre, u.correo, u.activo, c.activo AS cliente_activo
       FROM usuarios u LEFT JOIN clientes c ON c.id = u.cliente_id WHERE u.id = $1`,
    [s.uid],
  );
  if (!u || !u.activo) return null;
  if (u.rol === 'cliente' && !u.cliente_activo) return null;
  return { id: u.id, rol: u.rol, clienteId: u.cliente_id, nombre: u.nombre, correo: u.correo };
}

export async function exigirAdmin(): Promise<UsuarioSesion | NextResponse> {
  const u = await usuarioActual();
  if (!u) return NextResponse.json({ error: 'Tu sesión expiró. Vuelve a entrar.' }, { status: 401 });
  if (u.rol !== 'admin') return NextResponse.json({ error: 'No tienes permiso.' }, { status: 403 });
  return u;
}

export function errorJson(e: unknown, status = 500) {
  console.error(e);
  const msg = e instanceof Error ? e.message : 'Error inesperado';
  return NextResponse.json({ error: msg }, { status });
}
