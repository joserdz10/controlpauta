import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { guardarConfig, guardarPaginas, leerConfig, leerPaginas } from '@/lib/server/repo';
import type { Configuracion, Pagina } from '@/lib/tipos';

export const runtime = 'nodejs';

export async function PUT(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    const b = (await req.json()) as { config?: Partial<Configuracion>; paginas?: Pagina[] };
    if (b.config) await guardarConfig(b.config);
    if (Array.isArray(b.paginas)) await guardarPaginas(b.paginas);
    return NextResponse.json({ config: await leerConfig(), paginas: await leerPaginas() });
  } catch (e) { return errorJson(e); }
}
