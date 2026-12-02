import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { borrarCliente, ErrorValidacion, guardarCliente, leerClientes } from '@/lib/server/repo';
import type { Cliente } from '@/lib/tipos';

export const runtime = 'nodejs';

export async function PUT(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    const c = (await req.json()) as Cliente;
    await guardarCliente(c);
    return NextResponse.json({ clientes: await leerClientes() });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}

export async function DELETE(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });
  try {
    await borrarCliente(id);
    return NextResponse.json({ ok: true });
  } catch (e) { return errorJson(e); }
}
