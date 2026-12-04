import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { borrarMonitoreo, ErrorValidacion, guardarMonitoreo, leerMonitoreos } from '@/lib/server/repo';
import type { Monitoreo } from '@/lib/tipos';

export const runtime = 'nodejs';

export async function PUT(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    await guardarMonitoreo((await req.json()) as Monitoreo);
    return NextResponse.json({ monitoreos: await leerMonitoreos() });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}

export async function DELETE(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });
  try {
    await borrarMonitoreo(id);
    return NextResponse.json({ monitoreos: await leerMonitoreos() });
  } catch (e) { return errorJson(e); }
}
