import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { q } from '@/lib/server/db';
import { crearToken, COOKIE, opcionesCookie } from '@/lib/sesion-token';
import { nuevoId } from '@/lib/logica';

export const runtime = 'nodejs';

// Freno contra adivinar contraseñas: 8 intentos fallidos por IP cada 15 min.
const intentos = new Map<string, { n: number; desde: number }>();
const VENTANA = 15 * 60 * 1000;

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const ahora = Date.now();
  const reg = intentos.get(ip);
  if (reg && ahora - reg.desde < VENTANA && reg.n >= 8) return NextResponse.json({ error: 'Demasiados intentos. Espera 15 minutos.' }, { status: 429 });

  let correo = '', contrasena = '';
  try {
    const b = await req.json();
    correo = String(b.correo ?? '').trim().toLowerCase();
    contrasena = String(b.contrasena ?? '');
  } catch { return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 }); }

  try {
    // Primer administrador: se crea con ADMIN_EMAIL / ADMIN_PASSWORD la primera vez que entra.
    const adminEnv = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
    if (adminEnv && correo === adminEnv && process.env.ADMIN_PASSWORD && contrasena === process.env.ADMIN_PASSWORD) {
      const [existe] = await q('SELECT id FROM usuarios WHERE correo = $1', [adminEnv]);
      if (!existe) {
        await q("INSERT INTO usuarios (id, rol, nombre, correo, hash) VALUES ($1, 'admin', 'Administrador', $2, $3)", [nuevoId('u'), adminEnv, await bcrypt.hash(contrasena, 10)]);
      }
    }

    const [u] = await q<{ id: string; rol: 'admin' | 'cliente'; hash: string | null; activo: boolean; cliente_activo: boolean | null }>(
      'SELECT u.id, u.rol, u.hash, u.activo, c.activo AS cliente_activo FROM usuarios u LEFT JOIN clientes c ON c.id = u.cliente_id WHERE u.correo = $1',
      [correo],
    );
    const ok = !!u && !!u.hash && u.activo && (u.rol === 'admin' || !!u.cliente_activo) && (await bcrypt.compare(contrasena, u.hash));
    if (!ok) {
      const r = reg && ahora - reg.desde < VENTANA ? reg : { n: 0, desde: ahora };
      r.n += 1; intentos.set(ip, r);
      return NextResponse.json({ error: 'Correo o contraseña incorrectos' }, { status: 401 });
    }
    intentos.delete(ip);
    await q('UPDATE usuarios SET ultimo_acceso = now() WHERE id = $1', [u.id]);
    const res = NextResponse.json({ destino: u.rol === 'admin' ? '/admin' : '/portal' });
    res.cookies.set(COOKIE, await crearToken({ uid: u.id, rol: u.rol }), opcionesCookie);
    return res;
  } catch (e) {
    console.error(e);
    const m = e instanceof Error ? e.message : '';
    const error = m.includes('AUTH_SECRET') ? 'Falta AUTH_SECRET en Vercel o mide menos de 32 caracteres.'
      : m.includes('DATABASE_URL') ? 'Falta conectar la base de datos (Neon) al proyecto en Vercel.'
      : /ECONN|ENOTFOUND|timeout|password authentication|SSL/i.test(m) ? 'No se pudo conectar con la base de datos. Revisa Neon en Vercel.'
      : 'Error del servidor al iniciar sesión. Revisa Vercel → Logs.';
    return NextResponse.json({ error }, { status: 500 });
  }
}
