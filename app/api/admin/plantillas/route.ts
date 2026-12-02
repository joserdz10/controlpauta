import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { ErrorValidacion, guardarPlantilla, leerPlantillas } from '@/lib/server/repo';
import type { PlantillaReporte } from '@/lib/tipos';

export const runtime = 'nodejs';

export async function PUT(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    await guardarPlantilla((await req.json()) as PlantillaReporte);
    return NextResponse.json({ plantillas: await leerPlantillas() });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}
