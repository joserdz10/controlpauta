import { NextResponse } from 'next/server';
import { errorJson, usuarioActual } from '@/lib/server/auth';
import { leerAnuncios, leerClientes, leerDetalles, leerEstadoSync, leerPlantillas } from '@/lib/server/repo';
import { q } from '@/lib/server/db';
import { resolverAnuncio } from '@/lib/logica';
import { esPeriodo } from '@/lib/defaults';
import { asegurarRango } from '@/lib/server/sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300; // un rango nuevo se trae de Windsor al pedirlo

/**
 * Reporte del cliente. El cliente SIEMPRE sale de la sesión (nunca de la URL), y el servidor
 * filtra con las mismas reglas que ves en el panel: solo salen sus anuncios.
 * Un admin puede pedir ?cliente= para ver la vista del cliente.
 */
export async function GET(req: Request) {
  const u = await usuarioActual();
  if (!u) return NextResponse.json({ error: 'Tu sesión expiró. Vuelve a entrar.' }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const periodo = sp.get('periodo') ?? 'last_30d';
  if (!esPeriodo(periodo)) return NextResponse.json({ error: 'Periodo inválido' }, { status: 400 });
  const clienteId = u.rol === 'admin' ? sp.get('cliente') : u.clienteId;
  try {
    await asegurarRango(periodo);
    const clientes = await leerClientes();
    const cliente = clientes.find((c) => c.id === clienteId);
    if (!cliente) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 });
    const [anuncios, asignaciones, plantillas, sync] = await Promise.all([
      leerAnuncios(periodo),
      q<{ anuncio_id: string; cliente_id: string | null; fecha: Date }>('SELECT * FROM asignaciones'),
      leerPlantillas(), leerEstadoSync(periodo),
    ]);
    const asig = asignaciones.map((a) => ({ anuncioId: a.anuncio_id, clienteId: a.cliente_id, fecha: '' }));
    const suyos = anuncios.filter((a) => resolverAnuncio(a, clientes, asig).clienteId === cliente.id);
    const detalles = await leerDetalles(periodo, suyos.map((a) => a.id));
    const plantilla = plantillas.find((p) => p.id === cliente.plantillaReporte) ?? plantillas[0];
    const { usuarios: _u, notas: _n, reglas: _r, ...publico } = cliente; // no se exponen datos internos
    return NextResponse.json({
      cliente: { ...publico, usuarios: [], reglas: [], notas: '' }, plantilla, anuncios: suyos, detalles,
      actualizado: sync.find((s) => s.periodo === periodo)?.at ?? null, usuario: { nombre: u.nombre },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) { return errorJson(e); }
}
