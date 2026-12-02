import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { asignar, ErrorValidacion, quitarAsignaciones } from '@/lib/server/repo';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    const { ids, clienteId } = (await req.json()) as { ids: string[]; clienteId: string | null };
    await asignar(ids, clienteId ?? null);
    return NextResponse.json({ ok: true });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}

export async function DELETE(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    const { ids } = (await req.json()) as { ids: string[] };
    await quitarAsignaciones(Array.isArray(ids) ? ids : []);
    return NextResponse.json({ ok: true });
  } catch (e) { return errorJson(e); }
}
