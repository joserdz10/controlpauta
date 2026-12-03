import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { sincronizarMeta, sincronizarPeriodo, sincronizarPresupuestos } from '@/lib/server/sync';
import { esPeriodo } from '@/lib/defaults';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Botón "Actualizar ahora": un periodo por llamada (o Meta), para no exceder el tiempo límite. */
export async function POST(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    const { periodo, meta, presupuestos } = (await req.json()) as { periodo?: string; meta?: boolean; presupuestos?: boolean };
    if (presupuestos) return NextResponse.json(await sincronizarPresupuestos());
    if (meta) return NextResponse.json(await sincronizarMeta());
    if (!esPeriodo(periodo)) return NextResponse.json({ error: 'Periodo inválido' }, { status: 400 });
    return NextResponse.json(await sincronizarPeriodo(periodo));
  } catch (e) { return errorJson(e, 502); }
}
