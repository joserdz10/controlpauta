import { NextResponse, type NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { usuarioActual } from '@/lib/server/auth';
import { appConfigurada, COOKIE_ESTADO, urlDialogo, urlRetorno } from '@/lib/server/meta';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Botón "Conectar Meta": manda a la persona al inicio de sesión de Facebook. */
export async function GET(req: NextRequest) {
  const u = await usuarioActual();
  if (!u || u.rol !== 'admin') return NextResponse.redirect(new URL('/login', req.url));
  if (!appConfigurada()) {
    return NextResponse.redirect(new URL('/admin/configuracion?meta=sin-app', req.url));
  }
  const estado = randomBytes(24).toString('base64url');
  const res = NextResponse.redirect(urlDialogo(urlRetorno(req), estado));
  res.cookies.set(COOKIE_ESTADO, estado, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/meta', maxAge: 600 });
  return res;
}
