import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { leerBase, leerDetalles, leerEstadoSync } from '@/lib/server/repo';
import { esPeriodo } from '@/lib/defaults';
import { asegurarRango } from '@/lib/server/sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300; // un rango nuevo se trae de Windsor al pedirlo

export async function GET(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  const p = new URL(req.url).searchParams.get('periodo') ?? 'last_30d';
  if (!esPeriodo(p)) return NextResponse.json({ error: 'Periodo inválido' }, { status: 400 });
  try {
    await asegurarRango(p);
    const [db, detalles, sync] = await Promise.all([leerBase(p), leerDetalles(p), leerEstadoSync(p)]);
    return NextResponse.json({ db, detalles, sync, usuario: { nombre: u.nombre, correo: u.correo } }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) { return errorJson(e); }
}
