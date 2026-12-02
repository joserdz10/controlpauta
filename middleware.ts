import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, leerToken } from '@/lib/sesion-token';

// Primera barrera: sin cookie válida no se entra a /admin ni /portal.
// (Cada API vuelve a verificar al usuario contra la base de datos.)
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const t = await leerToken(req.cookies.get(COOKIE)?.value);
  const login = new URL('/login', req.url);

  if (pathname.startsWith('/admin')) {
    if (!t) return NextResponse.redirect(login);
    if (t.rol !== 'admin') return NextResponse.redirect(new URL('/portal', req.url));
  }
  if (pathname.startsWith('/portal') && !t) return NextResponse.redirect(login);
  if (pathname === '/login' && t) return NextResponse.redirect(new URL(t.rol === 'admin' ? '/admin' : '/portal', req.url));
  return NextResponse.next();
}

export const config = { matcher: ['/admin/:path*', '/portal/:path*', '/login'] };
