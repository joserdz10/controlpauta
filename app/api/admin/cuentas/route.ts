import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { ErrorValidacion, guardarCuenta, leerCuentas } from '@/lib/server/repo';
import type { CuentaPublicitaria } from '@/lib/tipos';

export const runtime = 'nodejs';

export async function PUT(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    await guardarCuenta((await req.json()) as CuentaPublicitaria);
    return NextResponse.json({ cuentas: await leerCuentas() });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}
