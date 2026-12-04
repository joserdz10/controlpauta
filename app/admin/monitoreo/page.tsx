'use client';
import Link from 'next/link';
import { useDatos } from '@/lib/store';
import { fint, fmt, totales } from '@/lib/logica';

export default function Monitoreos() {
  const { db } = useDatos();
  return (
    <>
      <div className="barra">
        <div><h1>Monitoreo</h1><span className="muted small">Elige los anuncios que quieres seguir y obtén su reporte y recomendaciones.</span></div>
        <div className="acciones"><Link className="btn btn-p" href="/admin/monitoreo/editar">+ Nuevo monitoreo</Link></div>
      </div>
      <div className="contenido">
        {db.monitoreos.length === 0 ? (
          <div className="card vacio">
            Aún no tienes monitoreos. <Link href="/admin/monitoreo/editar">Crea el primero</Link>: eliges con casillas los anuncios que quieres seguir y la plataforma arma su reporte y recomendaciones.
          </div>
        ) : (
          <div className="grid3">
            {db.monitoreos.map((m) => {
              const ads = db.anuncios.filter((a) => m.anuncios.includes(a.id));
              const t = totales(ads);
              const cliente = db.clientes.find((c) => c.id === m.clienteId);
              return (
                <section key={m.id} className="card" style={{ borderTop: `4px solid ${cliente?.color ?? 'var(--brand)'}` }}>
                  <h2>{m.nombre}</h2>
                  <div className="muted small">{cliente ? cliente.nombre : 'Sin cliente'} · {m.anuncios.length} anuncios seleccionados</div>
                  <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 8, margin: '14px 0' }}>
                    <div><div className="muted small">Inversión del periodo</div><b className="num">{fmt(t.inversion)}</b></div>
                    <div><div className="muted small">Con datos en el periodo</div><b className="num">{fint(ads.length)} de {m.anuncios.length}</b></div>
                  </div>
                  <div className="acciones">
                    <Link className="btn btn-p btn-sm" href={`/admin/monitoreo/ver?id=${m.id}`}>Reporte</Link>
                    <Link className="btn btn-sm" href={`/admin/monitoreo/ver?id=${m.id}&vista=recomendaciones`}>Recomendaciones</Link>
                    <Link className="btn btn-sm" href={`/admin/monitoreo/editar?id=${m.id}`}>Editar selección</Link>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
