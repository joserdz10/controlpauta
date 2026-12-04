'use client';
import { useMemo, useState } from 'react';
import { useDatos } from '@/lib/store';
import { anunciosDeCliente, diasEntre, fint, fmt, recomendarCuentas, type SolicitudPauta } from '@/lib/logica';
import { Medidor } from '@/components/ui';
import Link from 'next/link';
import { useAnalisis } from '@/components/Recomendaciones';
import { estimar } from '@/lib/recomendaciones';

const hoy = () => new Date().toISOString().slice(0, 10);
const mas = (d: number) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

export default function Planificador() {
  const { db, periodo } = useDatos();
  const [s, setS] = useState<SolicitudPauta>({ clienteId: db.clientes[0]?.id ?? '', presupuesto: 5000, tipo: 'total', inicio: hoy(), fin: mas(6), objetivo: 'Interacción' });
  const recs = useMemo(() => recomendarCuentas(db, s), [db, s]);
  const dias = diasEntre(s.inicio, s.fin);
  const diario = s.tipo === 'diario' ? s.presupuesto : s.presupuesto / dias;
  const fechasMal = Date.parse(s.fin) < Date.parse(s.inicio);
  const { detalles } = useDatos();
  const [base, setBase] = useState('cliente');
  const [tipo, setTipo] = useState<string | undefined>();
  const monitoreo = db.monitoreos.find((m) => m.id === base);
  const anunciosBase = useMemo(() => (monitoreo ? db.anuncios.filter((a) => monitoreo.anuncios.includes(a.id)) : s.clienteId ? anunciosDeCliente(db, s.clienteId) : db.anuncios), [db, monitoreo, s.clienteId]);
  const an = useAnalisis(anunciosBase, detalles, periodo, tipo);
  const total = s.tipo === 'diario' ? s.presupuesto * dias : s.presupuesto;
  const est = an ? estimar(an, total) : null;
  const etq = an?.tipoResultado === 'Alcance' ? 'personas alcanzadas' : an?.tipoResultado === 'ThruPlay' ? 'ThruPlays' : an?.tipoResultado === 'Lead' ? 'leads' : an?.tipoResultado === 'Conversación' ? 'conversaciones' : 'resultados';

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
          <div className="card-h">
            <div><h2>Plan recomendado</h2><p className="ayuda" style={{ margin: 0 }}>Con base en los resultados reales {monitoreo ? `del monitoreo "${monitoreo.nombre}"` : s.clienteId ? 'de los anuncios de este cliente' : 'de todos tus anuncios'} en el periodo elegido arriba.</p></div>
            <label className="campo" style={{ minWidth: 240 }}>Basar en
              <select value={base} onChange={(e) => { setBase(e.target.value); setTipo(undefined); }}>
                <option value="cliente">{s.clienteId ? 'Anuncios del cliente' : 'Todos los anuncios'}</option>
                {db.monitoreos.map((m) => <option key={m.id} value={m.id}>Monitoreo: {m.nombre}</option>)}
              </select>
            </label>
          </div>
          {!an ? <p className="muted">No hay anuncios con inversión para analizar en este periodo. Elige otro periodo o crea un monitoreo.</p> : <>
            {an.tiposDisponibles.length > 1 && (
              <div className="lista-chips" style={{ marginBottom: 12 }}>
                {an.tiposDisponibles.map((t) => <button key={t.tipo} className={`chip${t.tipo === an.tipoResultado ? ' on' : ''}`} onClick={() => setTipo(t.tipo)}>{t.tipo} · {t.anuncios}</button>)}
              </div>
            )}
            <div className="grid2">
              <div className="rec">
                <b>Resultados esperados</b>
                <p style={{ margin: '6px 0 0' }}>{est ? <>Con {fmt(total, 0)} esperas entre <b>{fint(est.bajo)}</b> y <b>{fint(est.alto)}</b> {etq} (lo más probable: {fint(est.medio)}).</> : 'Sin costo de referencia.'}</p>
                <p className="small muted" style={{ margin: '4px 0 0' }}>Costo por resultado de referencia: {fmt(an.costoPorResultado, 3)}{an.costoRango ? ` (rango ${fmt(an.costoRango[0], 3)} – ${fmt(an.costoRango[1], 3)})` : ''}</p>
              </div>
              <div className="rec">
                <b>Presupuesto y duración</b>
                <p style={{ margin: '6px 0 0' }}>Tu plan: {fmt(diario, 0)} al día por {dias} días.{an.diarioSugerido && an.duracionSugerida ? <> Lo que mejor te ha funcionado: <b>{fmt(an.diarioSugerido, 0)} al día por {an.duracionSugerida} días</b>.</> : ''}</p>
                {an.duracionSugerida && dias > an.duracionSugerida * 1.5 && <p className="small" style={{ margin: '4px 0 0', color: 'var(--warn)' }}>Tu plan dura bastante más de lo usual: prepara un segundo creativo para rotar a mitad.</p>}
                {an.frecuenciaMax && <p className="small muted" style={{ margin: '4px 0 0' }}>Cambia el creativo si la frecuencia pasa de {an.frecuenciaMax}.</p>}
              </div>
              <div className="rec">
                <b>Público</b>
                <p style={{ margin: '6px 0 0' }}>{an.publicos.mejores.length ? <>Prioriza <b>{an.publicos.mejores.map((x) => x.nombre).join(', ')}</b>.{an.publicos.peores.length ? ` Más caros: ${an.publicos.peores.map((x) => x.nombre).join(' y ')}.` : ''}</> : 'Sin desglose suficiente por edad y sexo.'}</p>
                {an.regiones.mejores.length > 0 && <p className="small muted" style={{ margin: '4px 0 0' }}>Regiones más eficientes: {an.regiones.mejores.map((x) => x.nombre).join(', ')}.</p>}
              </div>
              <div className="rec">
                <b>Ubicación y contenido</b>
                <p style={{ margin: '6px 0 0' }}>{an.ubicaciones.length ? <>Mejor ubicación: <b>{an.ubicaciones[0].nombre}</b>{an.ubicaciones[1] ? `, luego ${an.ubicaciones[1].nombre}` : ''}.</> : 'Sin desglose por ubicación.'} {an.formatos[0] ? `Formato: ${an.formatos[0].nombre.toLowerCase()}.` : ''}</p>
                {an.retencion && <p className="small muted" style={{ margin: '4px 0 0' }}>Tus videos se ven en promedio {an.retencion.tiempo.toFixed(1)} s; {Math.round(an.retencion.p50 * 100)}% llega a la mitad.</p>}
              </div>
            </div>
            {an.referencia?.segmentacion && (
              <p className="small" style={{ marginTop: 12 }}>
                <b>Segmentación de referencia</b> (tu anuncio más eficiente, {an.referencia.anuncio.nombre}): edad {an.referencia.segmentacion.edadMin ?? 18}–{an.referencia.segmentacion.edadMax ?? '65+'}, {an.referencia.segmentacion.generos.toLowerCase()}
                {an.referencia.segmentacion.lugares.length ? `, ${an.referencia.segmentacion.lugares.slice(0, 4).join(', ')}` : ''}
                {an.referencia.segmentacion.audiencias.length ? `, audiencias: ${an.referencia.segmentacion.audiencias.join(', ')}` : ''}
                {an.referencia.segmentacion.plataformas.length ? `, ${an.referencia.segmentacion.plataformas.join(' y ')}` : ''}.
              </p>
            )}
            {monitoreo && <Link className="btn btn-sm" href={`/admin/monitoreo/ver?id=${monitoreo.id}&vista=recomendaciones`}>Ver análisis completo</Link>}
          </>}
        </section>
        <section className="card">
          <h2>¿En qué cuenta?</h2>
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
