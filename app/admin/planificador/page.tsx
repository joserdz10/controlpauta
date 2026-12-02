'use client';
import { useMemo, useState } from 'react';
import { useDatos } from '@/lib/store';
import { diasEntre, fmt, recomendarCuentas, type SolicitudPauta } from '@/lib/logica';
import { Medidor } from '@/components/ui';

const hoy = () => new Date().toISOString().slice(0, 10);
const mas = (d: number) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

export default function Planificador() {
  const { db, periodo } = useDatos();
  const [s, setS] = useState<SolicitudPauta>({ clienteId: db.clientes[0]?.id ?? '', presupuesto: 5000, tipo: 'total', inicio: hoy(), fin: mas(6), objetivo: 'Interacción' });
  const recs = useMemo(() => recomendarCuentas(db, s), [db, s]);
  const dias = diasEntre(s.inicio, s.fin);
  const diario = s.tipo === 'diario' ? s.presupuesto : s.presupuesto / dias;
  const fechasMal = Date.parse(s.fin) < Date.parse(s.inicio);

  return (
    <>
      <div className="barra"><h1>¿Dónde lo pauto?</h1><span className="muted small">Captura la pauta nueva y te digo en qué cuenta cabe mejor.</span></div>
      <div className="contenido">
        <section className="card">
          <h2>Pauta nueva</h2>
          <div className="form" style={{ marginTop: 12 }}>
            <label className="campo">Cliente<select value={s.clienteId} onChange={(e) => setS({ ...s, clienteId: e.target.value })}><option value="">—</option>{db.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
            <label className="campo">Objetivo<select value={s.objetivo} onChange={(e) => setS({ ...s, objetivo: e.target.value })}>{['Interacción', 'Reconocimiento', 'Tráfico', 'Clientes potenciales', 'Ventas', 'Cualquiera'].map((o) => <option key={o}>{o}</option>)}</select></label>
            <label className="campo">Tipo de presupuesto<select value={s.tipo} onChange={(e) => setS({ ...s, tipo: e.target.value as SolicitudPauta['tipo'] })}><option value="total">Total (de toda la campaña)</option><option value="diario">Diario</option></select></label>
            <label className="campo">Presupuesto (MXN)<input type="number" min={0} step={500} value={s.presupuesto} onChange={(e) => setS({ ...s, presupuesto: Number(e.target.value) || 0 })} /></label>
            <label className="campo">Inicio<input type="date" value={s.inicio} onChange={(e) => setS({ ...s, inicio: e.target.value })} /></label>
            <label className="campo">Fin<input type="date" value={s.fin} min={s.inicio} onChange={(e) => setS({ ...s, fin: e.target.value })} /></label>
          </div>
          <p className="ayuda">{fechasMal ? <span style={{ color: 'var(--bad)' }}>La fecha de fin es antes del inicio.</span> : <>Son <b>{dias} días</b> → necesitas <b>{fmt(diario)}</b> diarios de espacio en la cuenta.</>}</p>
        </section>

        <section className="card">
          <h2>Recomendación</h2>
          <p className="ayuda" style={{ marginTop: 0 }}>Orden: primero que quepa en el espacio libre diario, luego que quede holgura, luego mejor costo histórico con ese objetivo (según el periodo elegido arriba). Es una sugerencia; tú decides.</p>
          {recs.map((r, i) => (
            <div key={r.cuenta.id} className={`rec${i === 0 && r.cabe ? ' top' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <b style={{ fontSize: 15 }}>{i + 1}. {r.cuenta.nombre}</b>
                  {i === 0 && r.cabe && <span className="tag ok">Recomendada</span>}
                  {!r.cabe && <span className="tag bad">No cabe</span>}
                </div>
                <div className="small muted num">Libre {fmt(r.libre, 0)} / día · CPM {fmt(r.cpmHistorico)}</div>
              </div>
              {r.usoDespues != null && <div style={{ marginTop: 8, maxWidth: 420 }}><div className="small muted">Uso del tope si la metes aquí</div><Medidor pct={Math.min(r.usoDespues, 100)} /></div>}
              <ul>{r.motivos.map((m, j) => <li key={j}>{m}</li>)}</ul>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
