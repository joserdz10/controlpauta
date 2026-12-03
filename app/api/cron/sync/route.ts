import { NextResponse } from 'next/server';
import { sincronizarMeta, sincronizarPeriodo, sincronizarPresupuestos } from '@/lib/server/sync';
import { PERIODOS } from '@/lib/defaults';
import type { Periodo } from '@/lib/tipos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Lo llama Vercel Cron cada madrugada (ver vercel.json). Vercel manda "Bearer CRON_SECRET". */
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get('authorization') !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  const resultado: Record<string, string> = {};
  for (const p of Object.keys(PERIODOS) as Periodo[]) {
    try { resultado[p] = `${(await sincronizarPeriodo(p)).filas} anuncios`; }
    catch (e) { resultado[p] = `error: ${e instanceof Error ? e.message : e}`; }
  }
  try { resultado.presupuestos = `${(await sincronizarPresupuestos()).cuentas} cuentas`; }
  catch (e) { resultado.presupuestos = `error: ${e instanceof Error ? e.message : e}`; }
  if (process.env.META_ACCESS_TOKEN) {
    try { const m = await sincronizarMeta(); resultado.meta = m.errores.length ? m.errores.join(' | ') : `${m.cuentas} cuentas`; }
    catch (e) { resultado.meta = `error: ${e instanceof Error ? e.message : e}`; }
  }
  return NextResponse.json(resultado);
}
