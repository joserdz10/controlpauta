import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { agregarCuenta, ErrorValidacion, guardarCuenta, leerCuentas, metaConfigurado, normalizarCuentaId, ocultarCuenta } from '@/lib/server/repo';
import { revisarCuentaMeta } from '@/lib/server/sync';
import type { CuentaPublicitaria } from '@/lib/tipos';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** Editar límite, comprometido, estado y notas. */
export async function PUT(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    await guardarCuenta((await req.json()) as CuentaPublicitaria);
    return NextResponse.json({ cuentas: await leerCuentas() });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}

/**
 * Acciones sobre cuentas:
 *  - agregar:   registra la cuenta y, si hay token de Meta, la verifica al momento
 *  - verificar: vuelve a leerla con el token de Meta
 *  - ocultar / mostrar: la saca o regresa de la plataforma (no borra historial)
 */
export async function POST(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try {
    const b = (await req.json()) as { accion?: string; id?: string; nombre?: string };
    let meta: { ok: boolean; error?: string; nombre?: string } | null = null;
    let id: string | null = null;

    if (b.accion === 'agregar') {
      id = (await agregarCuenta(b.id, b.nombre)).id;
      if (await metaConfigurado()) meta = await revisarCuentaMeta(id);
    } else if (b.accion === 'verificar') {
      id = normalizarCuentaId(b.id);
      if (!id) throw new ErrorValidacion('ID inválido');
      if (!(await metaConfigurado())) throw new ErrorValidacion('Primero conecta Meta en Configuración → Conexiones.');
      meta = await revisarCuentaMeta(id);
    } else if (b.accion === 'ocultar' || b.accion === 'mostrar') {
      id = normalizarCuentaId(b.id);
      if (!id) throw new ErrorValidacion('ID inválido');
      await ocultarCuenta(id, b.accion === 'ocultar');
    } else {
      throw new ErrorValidacion('Acción desconocida');
    }
    return NextResponse.json({ id, meta, cuentas: await leerCuentas() });
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion ? 400 : 500); }
}
