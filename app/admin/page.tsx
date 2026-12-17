'use client';
import Link from 'next/link';
import { useDatos } from '@/lib/store';
import { anunciosDeCliente, espacioLibre, fint, fmt, resolverAnuncio, totales, usoPct } from '@/lib/logica';
import { Barras, Medidor, Tile } from '@/components/ui';
import { nombrePeriodo } from '@/lib/defaults';

export default function AdminInicio() {
  const { db, periodo } = useDatos();
  const t = totales(db.anuncios);
  const resol = db.anuncios.map((a) => ({ a, r: resolverAnuncio(a, db.clientes, db.asignaciones) }));
  const sinCliente = resol.filter((x) => x.r.origen === 'sin-cliente');
  const conflictos = resol.filter((x) => x.r.origen === 'conflicto');
  const cuentasCerca = db.cuentas.filter((c) => (usoPct(c) ?? 0) >= 80);
  const sinTope = db.cuentas.filter((c) => c.limiteDiario == null);
  const libreTotal = db.cuentas.reduce((s, c) => s + (espacioLibre(c) ?? 0), 0);

  const porCliente = db.clientes.map((c) => {
    const ads = anunciosDeCliente(db, c.id);
    return { c, inv: totales(ads).inversion, n: ads.length };
  }).sort((a, b) => b.inv - a.inv);
  const invSin = sinCliente.reduce((s, x) => s + x.a.inversion, 0);

  return (
    <>
      <div className="barra"><h1>Inicio</h1><span className="muted">{nombrePeriodo(periodo)}</span></div>
      <div className="contenido">
        <div className="tiles">
          <Tile label="Inversión total" value={fmt(t.inversion)} note={`${t.anuncios} anuncios`} />
          <Tile label="Clientes activos" value={db.clientes.filter((c) => c.activo).length} />
          <Tile label="Espacio libre diario" value={fmt(libreTotal, 0)} note="Suma de todas las cuentas con tope" />
          <Tile label="Anuncios sin cliente" value={sinCliente.length + conflictos.length} note={sinCliente.length + conflictos.length ? 'Revisa la bandeja' : 'Todo asignado'} />
        </div>

        <div className="grid2">
          <section className="card">
            <h2>Pendientes</h2>
            <p className="muted small" style={{ marginTop: 0 }}>Lo que hay que resolver para que los reportes salgan completos.</p>
            <ul style={{ paddingLeft: 18, lineHeight: 1.8, margin: 0 }}>
              {sinCliente.length > 0 && <li><Link href="/admin/anuncios?f=sin-cliente">{sinCliente.length} anuncios sin cliente</Link> ({fmt(invSin)} de inversión que no aparece en ningún reporte)</li>}
              {conflictos.length > 0 && <li><Link href="/admin/anuncios?f=conflicto">{conflictos.length} anuncios que coinciden con dos clientes</Link></li>}
              {cuentasCerca.map((c) => <li key={c.id}>La cuenta <b>{c.nombre}</b> está al {Math.round(usoPct(c) ?? 0)}% de su tope diario</li>)}
              {sinTope.map((c) => <li key={c.id}><Link href="/admin/cuentas">Captura el tope diario de {c.nombre}</Link></li>)}
              {!db.config.metaConectado && <li><Link href="/admin/configuracion">Conecta la API de Meta</Link> para leer los topes en automático</li>}
            </ul>
          </section>

          <section className="card">
            <h2>Inversión por cliente</h2>
            <p className="muted small" style={{ marginTop: 0 }}>Según las reglas y asignaciones actuales.</p>
            <Barras filas={[
              ...porCliente.map(({ c, inv, n }) => ({ key: c.id, label: `${c.nombre} · ${n} anuncios`, value: inv, texto: fmt(inv, 0) })),
              ...(invSin ? [{ key: 'sin', label: `Sin cliente · ${sinCliente.length} anuncios`, value: invSin, texto: fmt(invSin, 0) }] : []),
            ]} />
          </section>
        </div>

        <section className="card" style={{ marginTop: 16 }}>
          <div className="card-h"><div><h2>Uso de tope diario por cuenta</h2><p className="muted small" style={{ margin: 0 }}>Comprometido vs. límite diario.</p></div><Link className="btn" href="/admin/cuentas">Editar topes</Link></div>
          <div className="tw">
            <table>
              <thead><tr><th className="l">Cuenta</th><th>Límite diario</th><th>Comprometido</th><th>Libre</th><th className="l" style={{ width: 220 }}>Uso</th></tr></thead>
              <tbody>
                {db.cuentas.map((c) => (
                  <tr key={c.id}>
                    <td className="l">{c.nombre}</td>
                    <td>{fmt(c.limiteDiario, 0)}</td>
                    <td>{fmt(c.comprometidoDiario, 0)}</td>
                    <td>{fmt(espacioLibre(c), 0)}</td>
                    <td className="l"><Medidor pct={usoPct(c)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ayuda">Impresiones del periodo: {fint(t.impresiones)} · ThruPlays: {fint(t.thruplays)}</p>
        </section>
      </div>
    </>
  );
}
