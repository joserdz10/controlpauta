import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { ErrorValidacion } from '@/lib/server/repo';
import { guardarImagen, leerImagen } from '@/lib/server/pautas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Subir la imagen del anuncio (se guarda en la base y se manda a Meta al publicar). */
export async function POST(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    const f = (await req.formData()).get('archivo');
    if (!(f instanceof File)) throw new ErrorValidacion('No llegó ningún archivo.');
    return NextResponse.json({ id: await guardarImagen(f) });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}

export async function GET(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!/^img-[a-f0-9]{16}$/.test(id)) return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
  const a = await leerImagen(id);
  if (!a) return NextResponse.json({ error: 'No existe' }, { status: 404 });
  return new NextResponse(new Uint8Array(a.bytes), { headers: { 'Content-Type': a.tipo, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
}
