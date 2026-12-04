import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { borrarAdmin, ErrorValidacion, guardarAdmin, leerAdmins, type Admin } from '@/lib/server/repo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try { return NextResponse.json({ admins: await leerAdmins(), yo: u.id }); } catch (e) { return errorJson(e); }
}

export async function PUT(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    await guardarAdmin((await req.json()) as Admin, u.id);
    return NextResponse.json({ admins: await leerAdmins(), yo: u.id });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}

export async function DELETE(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });
  try {
    await borrarAdmin(id, u.id);
    return NextResponse.json({ admins: await leerAdmins(), yo: u.id });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}
