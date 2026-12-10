import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { usuarioActual } from '@/lib/server/auth';
import { canjearCodigo, COOKIE_ESTADO, guardarConexion, urlRetorno } from '@/lib/server/meta';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function igual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Facebook regresa aquí con el código; lo cambiamos por un token de larga duración y lo guardamos cifrado. */
export async function GET(req: NextRequest) {
  const destino = (r: string) => {
    const res = NextResponse.redirect(new URL(`/admin/configuracion?meta=${r}`, req.url));
    res.cookies.delete({ name: COOKIE_ESTADO, path: '/api/meta' });
    return res;
  };
  const u = await usuarioActual();
  if (!u || u.rol !== 'admin') return NextResponse.redirect(new URL('/login', req.url));

  const p = req.nextUrl.searchParams;
  const estado = req.cookies.get(COOKIE_ESTADO)?.value;
  if (!estado || !p.get('state') || !igual(estado, p.get('state')!)) return destino('estado-invalido');
  if (p.get('error')) return destino('cancelado');
  const codigo = p.get('code');
  if (!codigo) return destino('sin-codigo');

  try {
    const { token, expiraEnSeg } = await canjearCodigo(codigo, urlRetorno(req));
    await guardarConexion(token, expiraEnSeg, u.nombre || u.correo);
    return destino('ok');
  } catch (e) {
    console.error('Conexión Meta:', e);
    return destino('error');
  }
}
