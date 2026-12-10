import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { ErrorValidacion } from '@/lib/server/repo';
import { accionPauta, guardarPauta, leerPauta, listarPautas, revisarCupo, ultimosDatosCliente, vistaPrevia, type Accion } from '@/lib/server/pautas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300; // crear un video en Meta puede tardar

const ACCIONES: Accion[] = ['enviar', 'aprobar', 'pedir_cambios', 'publicar', 'activar', 'pausar', 'cancelar', 'reabrir', 'duplicar', 'estado_meta'];
const status = (e: unknown) => (e instanceof ErrorValidacion ? 400 : 500);

/** ?id= → una pauta con bitácora y cupo; ?id=&vista=1 → vista previa de Meta; ?ultimos=cliente → datos para llenar; sin nada → lista. */
export async function GET(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  const p = new URL(req.url).searchParams;
  try {
    if (p.get('ultimos')) return NextResponse.json({ ultimos: await ultimosDatosCliente(p.get('ultimos')!) });
    const id = p.get('id');
    if (!id) return NextResponse.json({ pautas: await listarPautas(), yo: u.id });
    if (p.get('vista')) return NextResponse.json({ vistas: await vistaPrevia(id) });
    const r = await leerPauta(id);
    const cupo = r.pauta.spec.cuentaId ? await revisarCupo(r.pauta.spec) : null;
    return NextResponse.json({ ...r, cupo, yo: u.id });
  } catch (e) { return errorJson(e, status(e)); }
}

/** Guardar borrador. */
export async function PUT(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    const b = (await req.json()) as { id?: string | null; spec?: unknown };
    const id = await guardarPauta(b.id || null, b.spec, u);
    return NextResponse.json({ id });
  } catch (e) { return errorJson(e, status(e)); }
}

/** Acciones del flujo: enviar, aprobar, pedir_cambios, publicar, activar, pausar, cancelar, reabrir, duplicar, estado_meta. */
export async function POST(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    const b = (await req.json()) as { id?: string; accion?: Accion; nota?: string; checks?: Record<string, boolean>; forzar?: boolean };
    if (!b.id || !b.accion || !ACCIONES.includes(b.accion)) throw new ErrorValidacion('Petición inválida.');
    return NextResponse.json(await accionPauta(b.id, b.accion, u, { nota: b.nota, checks: b.checks, forzar: b.forzar }));
  } catch (e) { return errorJson(e, status(e)); }
}
