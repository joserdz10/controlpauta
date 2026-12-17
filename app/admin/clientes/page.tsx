'use client';
import Link from 'next/link';
import { useDatos } from '@/lib/store';
import { nombrePeriodo } from '@/lib/defaults';
import { anunciosDeCliente, ETIQUETA_REGLA, fmt, totales } from '@/lib/logica';

export default function Clientes() {
  const { db, periodo } = useDatos();
  return (
    <>
      <div className="barra">
        <h1>Clientes</h1>
        <div className="acciones"><Link className="btn btn-p" href="/admin/clientes/editar">+ Nuevo cliente</Link></div>
      </div>
      <div className="contenido">
        {db.clientes.length === 0 ? (
          <div className="card vacio">Aún no hay clientes. <Link href="/admin/clientes/editar">Da de alta el primero</Link>.</div>
        ) : (
          <div className="tw">
            <table>
              <thead><tr><th className="l">Cliente</th><th className="l">Cómo se reconocen sus anuncios</th><th className="l">Cuentas</th><th>Usuarios</th><th>Anuncios</th><th>Inversión ({nombrePeriodo(periodo).toLowerCase()})</th><th className="l">Estado</th><th></th></tr></thead>
              <tbody>
                {db.clientes.map((c) => {
                  const ads = anunciosDeCliente(db, c.id);
                  return (
                    <tr key={c.id}>
                      <td className="l"><span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><span className="dot" style={{ background: c.color }} /><b>{c.nombre}</b></span></td>
                      <td className="l small">{c.reglas.length ? c.reglas.map((r) => <div key={r.id}>{ETIQUETA_REGLA[r.tipo]} <b>{r.valor}</b></div>) : <span className="tag warn">Sin reglas</span>}</td>
                      <td className="l small">{c.cuentas.length ? c.cuentas.map((id) => db.cuentas.find((x) => x.id === id)?.nombre ?? id).join(', ') : 'Todas'}</td>
                      <td>{c.usuarios.length}</td>
                      <td>{ads.length}</td>
                      <td>{fmt(totales(ads).inversion)}</td>
                      <td className="l">{c.activo ? <span className="tag ok">Activo</span> : <span className="tag">Inactivo</span>}</td>
                      <td><div className="acciones" style={{ justifyContent: 'flex-end' }}>
                        <Link className="btn btn-sm" href={`/admin/reportes?cliente=${c.id}`}>Reporte</Link>
                        <Link className="btn btn-sm" href={`/admin/clientes/editar?id=${c.id}`}>Editar</Link>
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
