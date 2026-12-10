import { NextResponse } from 'next/server';
import { errorJson, exigirAdmin } from '@/lib/server/auth';
import { borrarConexion, estadoConexion, graph, ErrorMeta, todas } from '@/lib/server/meta';
import { ErrorValidacion, normalizarCuentaId } from '@/lib/server/repo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Sin parámetros: estado de la conexión.
 * ?buscar=paginas&cuenta=ID   → páginas con las que esa cuenta puede anunciar (y su Instagram)
 * ?buscar=lugares&q=texto     → estados y ciudades para segmentar
 * ?buscar=intereses&q=texto   → intereses para segmentar
 */
export async function GET(req: Request) {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  const p = new URL(req.url).searchParams;
  const buscar = p.get('buscar');
  try {
    if (!buscar) return NextResponse.json({ conexion: await estadoConexion() });

    if (buscar === 'paginas') {
      const cuenta = normalizarCuentaId(p.get('cuenta'));
      if (!cuenta) throw new ErrorValidacion('Cuenta inválida.');
      const pags = await todas<{ id: string; name: string }>(`act_${cuenta}/promote_pages`, { fields: 'id,name' });
      // El Instagram vinculado se intenta leer por página; si la persona no tiene permiso, se omite.
      const conIg = await Promise.all(pags.slice(0, 50).map(async (pg) => {
        try {
          const r = await graph<{ instagram_business_account?: { id: string; username?: string } }>('GET', pg.id, { fields: 'instagram_business_account{id,username}' });
          return { id: pg.id, nombre: pg.name, instagram: r.instagram_business_account ?? null };
        } catch { return { id: pg.id, nombre: pg.name, instagram: null }; }
      }));
      return NextResponse.json({ paginas: conIg });
    }

    const texto = (p.get('q') ?? '').trim().slice(0, 80);
    if (texto.length < 2) return NextResponse.json({ resultados: [] });

    if (buscar === 'lugares') {
      const r = await graph<{ data: { key: string; name: string; type: string; region?: string; country_name?: string }[] }>('GET', 'search', {
        type: 'adgeolocation', q: texto, location_types: ['region', 'city', 'country'], limit: 15,
      });
      return NextResponse.json({
        resultados: r.data.filter((x) => ['region', 'city', 'country'].includes(x.type)).map((x) => ({
          key: x.key, tipo: x.type, nombre: [x.name, x.type === 'city' ? x.region : null, x.type !== 'country' ? x.country_name : null].filter(Boolean).join(', '),
        })),
      });
    }
    if (buscar === 'intereses') {
      const r = await graph<{ data: { id: string; name: string; audience_size_lower_bound?: number; audience_size_upper_bound?: number; path?: string[] }[] }>('GET', 'search', {
        type: 'adinterest', q: texto, limit: 15, locale: 'es_LA',
      });
      return NextResponse.json({ resultados: r.data.map((x) => ({ id: x.id, nombre: x.name, tamano: x.audience_size_upper_bound ?? null, ruta: (x.path ?? []).join(' › ') })) });
    }
    throw new ErrorValidacion('Búsqueda desconocida.');
  } catch (e) { return errorJson(e, e instanceof ErrorValidacion || e instanceof ErrorMeta ? 400 : 500); }
}

/** Desconectar Meta (borra el token guardado). */
export async function DELETE() {
  const u = await exigirAdmin();
  if (u instanceof NextResponse) return u;
  try { await borrarConexion(); return NextResponse.json({ conexion: await estadoConexion() }); }
  catch (e) { return errorJson(e); }
}
