import { NextResponse } from 'next/server';
import { limpiarRangos, sincronizarMeta, sincronizarPeriodo, sincronizarPresupuestos } from '@/lib/server/sync';
import { PERIODOS } from '@/lib/defaults';
import type { Periodo } from '@/lib/tipos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const RAPIDOS: Periodo[] = ['last_7d', 'last_14d', 'last_30d', 'this_monthT'];

/** Lo llama Vercel Cron (ver vercel.json): completo a las 3am y ?rapido=1 cada hora de 7am a 11pm (CDMX). */
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get('authorization') !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  const resultado: Record<string, string> = {};
  // ?rapido=1 → actualización de cada hora: solo los periodos cortos (los que se consultan a diario).
  const rapido = new URL(req.url).searchParams.has('rapido');
  const periodos = (Object.keys(PERIODOS) as Periodo[]).filter((p) => !rapido || RAPIDOS.includes(p));
  await Promise.all(periodos.map(async (p) => {
    try { resultado[p] = `${(await sincronizarPeriodo(p)).filas} anuncios`; }
    catch (e) { resultado[p] = `error: ${e instanceof Error ? e.message : e}`; }
  }));
  try { resultado.presupuestos = `${(await sincronizarPresupuestos()).cuentas} cuentas`; }
  catch (e) { resultado.presupuestos = `error: ${e instanceof Error ? e.message : e}`; }
  if (!rapido) await limpiarRangos().catch((e) => console.error('limpiarRangos', e));
  if (!rapido && process.env.META_ACCESS_TOKEN) {
    try { const m = await sincronizarMeta(); resultado.meta = m.errores.length ? m.errores.join(' | ') : `${m.cuentas} cuentas`; }
    catch (e) { resultado.meta = `error: ${e instanceof Error ? e.message : e}`; }
  }
  return NextResponse.json(resultado);
}
