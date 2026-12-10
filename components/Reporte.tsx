'use client';
import { useMemo, useState } from 'react';
import type { Anuncio, Cliente, DetalleAnuncio, PlantillaReporte } from '@/lib/tipos';
import { fint, fmt, fpct, totales } from '@/lib/logica';
import { Tile } from './ui';
import { alcanceTotal, descargarCSV, tablaAdsManager } from '@/lib/formatoAdsManager';

const EDADES = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
const ETQ_METRICA: Record<PlantillaReporte['metricaPrincipal'], string> = {
  thruplays: 'ThruPlays', resultados: 'Resultados', alcance: 'Alcance', clics: 'Clics', interacciones: 'Interacciones',
};

function valorPrincipal(a: Anuncio, m: PlantillaReporte['metricaPrincipal']) {
  return m === 'thruplays' ? a.thruplays : m === 'alcance' ? a.alcance : m === 'clics' ? a.clics : m === 'interacciones' ? a.interacciones : a.resultados;
}

function csv(ads: Anuncio[], m: PlantillaReporte['metricaPrincipal'], nombre: string) {
  const enc = ['Anuncio', 'ID', 'Campaña', 'Página', 'Inversión', ETQ_METRICA[m], `Costo por ${ETQ_METRICA[m]}`, 'Impresiones', 'Alcance', 'Frecuencia', 'CPM', 'Clics', 'ThruPlays', 'Enlace'];
  const esc = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const filas = ads.map((a) => { const r = valorPrincipal(a, m); return [a.nombre, a.id, a.campana, a.pagina, a.inversion, r, r ? (a.inversion / r).toFixed(4) : '', a.impresiones, a.alcance, a.frecuencia, a.impresiones ? ((a.inversion / a.impresiones) * 1000).toFixed(2) : '', a.clics, a.thruplays, a.enlace ?? ''].map(esc).join(','); });
  const blob = new Blob(['﻿' + [enc.join(','), ...filas].join('\n')], { type: 'text/csv;charset=utf-8' });
  const el = document.createElement('a'); el.href = URL.createObjectURL(blob); el.download = `${nombre}.csv`; el.click(); URL.revokeObjectURL(el.href);
}

export default function Reporte({ cliente, anuncios: todos, plantilla, periodo, detalles, agencia = 'Pautas', actualizado, onGuardarSeleccion }: {
  cliente: Cliente; anuncios: Anuncio[]; plantilla: PlantillaReporte; periodo: string; detalles: Record<string, DetalleAnuncio>;
  agencia?: string; actualizado?: string | null;
  /** Si se da, aparece "Guardar como monitoreo" con los anuncios seleccionados. */
  onGuardarSeleccion?: (ids: string[]) => void;
}) {
  const DETALLES = detalles;
  // Selección con casillas: si hay anuncios marcados, TODO el reporte se calcula solo con ellos.
  const [sel, setSel] = useState<Set<string>>(new Set());
  const selValida = useMemo(() => todos.filter((a) => sel.has(a.id)).map((a) => a.id), [todos, sel]);
  const anuncios = useMemo(() => (selValida.length ? todos.filter((a) => selValida.includes(a.id)) : todos), [todos, selValida]);
  const filtrando = selValida.length > 0;
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const m = plantilla.metricaPrincipal;
  const t = totales(anuncios);
  const principal = anuncios.reduce((s, a) => s + valorPrincipal(a, m), 0);
  const costoPrincipal = principal ? t.inversion / principal : null;
  const ver = (s: PlantillaReporte['secciones'][number]) => plantilla.secciones.includes(s);
  const [orden, setOrden] = useState<'inversion' | 'costo' | 'principal'>('inversion');

  const ordenados = useMemo(() => [...anuncios].sort((a, b) => {
    if (orden === 'principal') return valorPrincipal(b, m) - valorPrincipal(a, m);
    if (orden === 'costo') { const ca = valorPrincipal(a, m) ? a.inversion / valorPrincipal(a, m) : Infinity; const cb = valorPrincipal(b, m) ? b.inversion / valorPrincipal(b, m) : Infinity; return ca - cb; }
    return b.inversion - a.inversion;
  }), [anuncios, orden, m]);
  const ordenTabla = useMemo(() => [...todos].sort((a, b) => {
    if (orden === 'principal') return valorPrincipal(b, m) - valorPrincipal(a, m);
    if (orden === 'costo') { const ca = valorPrincipal(a, m) ? a.inversion / valorPrincipal(a, m) : Infinity; const cb = valorPrincipal(b, m) ? b.inversion / valorPrincipal(b, m) : Infinity; return ca - cb; }
    return b.inversion - a.inversion;
  }), [todos, orden, m]);
  const todosMarcados = todos.length > 0 && todos.every((a) => sel.has(a.id));

  const mejor = [...anuncios].filter((a) => valorPrincipal(a, m) > 0 && a.inversion > 200).sort((a, b) => a.inversion / valorPrincipal(a, m) - b.inversion / valorPrincipal(b, m))[0];

  // Desglose edad/sexo y video: solo de los anuncios que lo tienen
  const conDetalle = anuncios.filter((a) => DETALLES[a.id]?.desglose?.length);
  const conVideo = anuncios.filter((a) => (DETALLES[a.id]?.video?.p25 ?? 0) > 0);
  const desg = useMemo(() => {
    const mapa = new Map<string, { h: number; mu: number; gasto: number; res: number }>();
    for (const a of conDetalle) for (const f of DETALLES[a.id].desglose) {
      const x = mapa.get(f.edad) ?? { h: 0, mu: 0, gasto: 0, res: 0 };
      if (f.sexo === 'Hombre') x.h += f.resultados; else if (f.sexo === 'Mujer') x.mu += f.resultados;
      x.gasto += f.gasto; x.res += f.resultados;
      mapa.set(f.edad, x);
    }
    return EDADES.map((e) => ({ edad: e, ...(mapa.get(e) ?? { h: 0, mu: 0, gasto: 0, res: 0 }) }));
  }, [conDetalle]);
  const maxLado = Math.max(...desg.map((d) => Math.max(d.h, d.mu)), 1);
  const mejorEdad = [...desg].filter((d) => d.res > 0).sort((a, b) => a.gasto / a.res - b.gasto / b.res)[0];
  const video = conVideo.reduce((v, a) => { const d = DETALLES[a.id].video; return { p25: v.p25 + d.p25, p50: v.p50 + d.p50, p75: v.p75 + d.p75, p95: v.p95 + d.p95, p100: v.p100 + d.p100, rep: v.rep + d.reproducciones }; }, { p25: 0, p50: 0, p75: 0, p95: 0, p100: 0, rep: 0 });
  const tiempo = conVideo.length ? conVideo.reduce((s, a) => s + DETALLES[a.id].video.tiempoPromedio * DETALLES[a.id].video.reproducciones, 0) / (video.rep || 1) : null;

  return (
    <div style={{ ['--c' as string]: cliente.color }}>
      <div className="rep-h">
        <div className="muted small">Reporte de resultados · {periodo}</div>
        <h1 style={{ marginTop: 4 }}>{cliente.nombre}</h1>
      </div>

      {todos.length > 1 && ver('anuncios') && (
        <div className={`no-print seleccion${filtrando ? ' on' : ''}`}>
          {filtrando ? (
            <>
              <span><b>Reporte de {selValida.length} de {todos.length} anuncios seleccionados.</b> Todas las cifras, gráficas y descargas son solo de esos.</span>
              <span className="acciones">
                <a className="btn btn-sm" href="#tabla-anuncios">Cambiar selección</a>
                {onGuardarSeleccion && <button className="btn btn-sm" onClick={() => onGuardarSeleccion(selValida)}>Guardar como monitoreo</button>}
                <button className="btn btn-sm" onClick={() => setSel(new Set())}>Ver todos de nuevo</button>
              </span>
            </>
          ) : (
            <span className="small">Para un reporte de solo algunos anuncios, márcalos en la tabla <a href="#tabla-anuncios">Resultados por anuncio</a>: todo el reporte se recalcula con los seleccionados.</span>
          )}
        </div>
      )}
      {filtrando && <p className="small muted" style={{ marginTop: -6 }}>Selección: {anuncios.map((a) => a.nombre).join(' · ')}</p>}

      <div className="acciones no-print" style={{ marginBottom: 16 }}>
        <button className="btn btn-p" onClick={() => descargarCSV(tablaAdsManager(ordenados, DETALLES), `${cliente.nombre} - ${periodo}`)} disabled={!conDetalle.length} title="Mismas 47 columnas que el export de Ads Manager">Descargar formato Ads Manager (CSV)</button>
        <button className="btn" onClick={() => csv(ordenados, m, `resumen-${cliente.nombre}`)} disabled={!anuncios.length}>Resumen por anuncio (CSV)</button>
        <button className="btn" onClick={() => window.print()}>Descargar PDF</button>
      </div>

      {todos.length === 0 ? <div className="card vacio">No hay anuncios de este cliente en el periodo.</div> : <>
        {ver('resumen') && <>
          <p className="lead">
            Se invirtieron <b>{fmt(t.inversion)}</b> en <b>{t.anuncios}</b> anuncios, que lograron <b>{fint(principal)} {ETQ_METRICA[m].toLowerCase()}</b>
            {costoPrincipal != null && <> a <b>{fmt(costoPrincipal, 3)}</b> cada uno</>}.
            {mejor && <> El anuncio más eficiente fue <b>{mejor.nombre}</b> ({fmt(mejor.inversion / valorPrincipal(mejor, m), 3)} por {ETQ_METRICA[m].toLowerCase().replace(/s$/, '')}).</>}
            {ver('edadSexo') && mejorEdad && <> Por edad, el público de <b>{mejorEdad.edad}</b> salió más barato.</>}
          </p>
          <div className="tiles">
            <Tile label="Inversión" value={fmt(t.inversion)} />
            <Tile label={ETQ_METRICA[m]} value={fint(principal)} />
            <Tile label={`Costo por ${ETQ_METRICA[m].toLowerCase().replace(/s$/, '')}`} value={fmt(costoPrincipal, 3)} />
            <Tile label="Impresiones" value={fint(t.impresiones)} />
            <Tile label="CPM" value={fmt(t.cpm)} note="Costo por mil impresiones" />
            <Tile label="CTR" value={fpct(t.ctr)} note="Clics ÷ impresiones" />
          </div>
        </>}

        {ver('edadSexo') && (
          <section className="card">
            <h2>{ETQ_METRICA.resultados} por edad y sexo</h2>
            {conDetalle.length === 0 ? <p className="muted small">Sin desglose por edad y sexo en este periodo.</p> : <>
              <p className="muted small" style={{ marginTop: 0 }}>Resultado de cada anuncio según su objetivo (ThruPlay, lead, conversación o alcance) · {conDetalle.length} de {anuncios.length} anuncios</p>
              <div className="leyenda"><span><i className="dot" style={{ background: cliente.color }} />Hombres</span><span><i className="dot" style={{ background: 'var(--brand)' }} />Mujeres</span></div>
              <div className="piramide">
                {desg.map((d) => (
                  <div key={d.edad} style={{ display: 'contents' }}>
                    <div className="izq"><span className="num small">{fint(d.h)}</span><div className="b" style={{ width: `${(d.h / maxLado) * 85}%`, background: cliente.color }} /></div>
                    <div className="edad">{d.edad}</div>
                    <div className="der"><div className="b" style={{ width: `${(d.mu / maxLado) * 85}%`, background: 'var(--brand)' }} /><span className="num small">{fint(d.mu)}</span></div>
                  </div>
                ))}
              </div>
              <div className="tw" style={{ marginTop: 14 }}>
                <table>
                  <thead><tr><th className="l">Edad</th><th>Gasto</th><th>Resultados</th><th>Costo por resultado</th></tr></thead>
                  <tbody>{desg.map((d) => <tr key={d.edad}><td className="l">{d.edad}</td><td>{fmt(d.gasto)}</td><td>{fint(d.res)}</td><td>{fmt(d.res ? d.gasto / d.res : null, 3)}</td></tr>)}</tbody>
                </table>
              </div>
            </>}
          </section>
        )}

        {ver('video') && (
          <section className="card">
            <h2>Retención del video</h2>
            {conVideo.length === 0 ? <p className="muted small">Ningún anuncio de video en este periodo.</p> : <>
              <p className="muted small" style={{ marginTop: 0 }}>De {fint(video.rep)} reproducciones · tiempo promedio {tiempo?.toFixed(1)} s</p>
              <div className="embudo">
                {([['25%', video.p25], ['50%', video.p50], ['75%', video.p75], ['95%', video.p95], ['100%', video.p100]] as const).map(([l, v]) => (
                  <div key={l} className="paso">
                    <span>Vieron {l}</span>
                    <div className="track"><div className="fill" style={{ width: `${(v / (video.p25 || 1)) * 100}%`, background: cliente.color }} /></div>
                    <span className="num">{fint(v)} · {fpct(video.rep ? (v / video.rep) * 100 : null, 1)}</span>
                  </div>
                ))}
              </div>
            </>}
          </section>
        )}

        {ver('calidad') && (
          <section className="card">
            <h2>Clasificaciones de calidad</h2>
            <p className="muted small" style={{ marginTop: 0 }}>Cómo califica Meta cada anuncio frente a otros que compiten por el mismo público.</p>
            <div className="tw">
              <table>
                <thead><tr><th className="l">Anuncio</th><th className="l">Calidad</th><th className="l">Interacción</th><th className="l">Conversión</th></tr></thead>
                <tbody>{anuncios.map((a) => (
                  <tr key={a.id}><td className="nombre">{a.nombre}</td>
                    {(['calidad', 'interaccion', 'conversion'] as const).map((k) => { const v = a.calidad?.[k] ?? '—'; return <td key={k} className="l"><span className={`tag ${v.startsWith('Superior') ? 'ok' : v.startsWith('Inferior') ? 'bad' : ''}`}>{v}</span></td>; })}
                  </tr>))}</tbody>
              </table>
            </div>
          </section>
        )}

        {ver('anuncios') && (
          <section className="card" id="tabla-anuncios" style={{ scrollMarginTop: 80 }}>
            <div className="card-h">
              <div><h2>Resultados por anuncio</h2><p className="muted small no-print" style={{ margin: 0 }}>Marca las casillas para hacer el reporte y las estadísticas solo de esos anuncios.</p></div>
              <label className="campo no-print" style={{ flexDirection: 'row', alignItems: 'center' }}>Ordenar por
                <select className="inp" style={{ width: 'auto' }} value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)}>
                  <option value="inversion">Inversión</option><option value="principal">{ETQ_METRICA[m]}</option><option value="costo">Más eficiente</option>
                </select>
              </label>
            </div>
            <div className="tw">
              <table>
                <thead><tr><th className="l no-print" style={{ width: 32 }}><input type="checkbox" checked={todosMarcados} onChange={() => setSel(todosMarcados ? new Set() : new Set(todos.map((a) => a.id)))} aria-label="Seleccionar todos" /></th><th className="l">Anuncio</th><th className="l">Página</th><th>Inversión</th><th>{ETQ_METRICA[m]}</th><th>Costo c/u</th><th>Impresiones</th>{m !== 'alcance' && <th>Alcance</th>}<th>Frecuencia</th><th>CPM</th>{ver('enlaces') && <th className="l">Publicación</th>}</tr></thead>
                <tbody>
                  {(filtrando ? ordenTabla : ordenados).map((a) => { const r = valorPrincipal(a, m); const marcado = sel.has(a.id); return (
                    <tr key={a.id} className={filtrando && !marcado ? 'fuera' : undefined} style={marcado ? { background: 'var(--brand-soft)' } : undefined}>
                      <td className="l no-print"><input type="checkbox" checked={marcado} onChange={() => toggle(a.id)} aria-label={`Seleccionar ${a.nombre}`} /></td>
                      <td className="nombre">{a.nombre}</td>
                      <td className="l">{a.pagina}</td>
                      <td>{fmt(a.inversion)}</td>
                      <td>{fint(r)}</td>
                      <td>{fmt(r ? a.inversion / r : null, 3)}</td>
                      <td>{fint(a.impresiones)}</td>
                      {m !== 'alcance' && <td>{fint(a.alcance)}</td>}
                      <td>{a.frecuencia.toFixed(2)}</td>
                      <td>{fmt(a.impresiones ? (a.inversion / a.impresiones) * 1000 : null)}</td>
                      {ver('enlaces') && <td className="l"><Enlaces a={a} /></td>}
                    </tr>
                  ); })}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {ver('edadSexo') && conDetalle.length > 0 && <TablaCompleta anuncios={ordenados} detalles={DETALLES} />}
      </>}
      <p className="muted small" style={{ marginTop: 18 }}>Datos de Meta Ads · {agencia}{actualizado ? ` · actualizado ${new Date(actualizado).toLocaleString('es-MX')}` : ''}</p>
    </div>
  );
}

function TablaCompleta({ anuncios, detalles }: { anuncios: Anuncio[]; detalles: Record<string, DetalleAnuncio> }) {
  const [abierta, setAbierta] = useState(false);
  const tabla = useMemo(() => (abierta ? tablaAdsManager(anuncios, detalles) : null), [abierta, anuncios, detalles]);
  const exacto = useMemo(() => alcanceTotal(anuncios.filter((a) => detalles[a.id]?.desglose?.length), detalles).exacto, [anuncios, detalles]);
  const fmtCelda = (v: string | number | null) => (v == null || v === '' ? '' : typeof v === 'number' ? (Number.isInteger(v) ? fint(v) : v.toLocaleString('es-MX', { maximumFractionDigits: 4 })) : v);
  return (
    <section className="card">
      <div className="card-h">
        <div><h2>Detalle completo (formato Ads Manager)</h2><p className="muted small" style={{ margin: 0 }}>Las mismas 47 columnas del export de Ads Manager: una fila por anuncio, edad y sexo.</p></div>
        <button className="btn no-print" onClick={() => setAbierta(!abierta)}>{abierta ? 'Ocultar tabla' : 'Ver tabla completa'}</button>
      </div>
      {tabla && (
        <div className="tw" style={{ maxHeight: 560, overflow: 'auto' }}>
          <table>
            <thead><tr>{tabla[0].map((h, i) => <th key={i} className="l">{h}</th>)}</tr></thead>
            <tbody>
              {tabla.slice(1).map((fila, i) => (
                <tr key={i} style={i === 0 ? { fontWeight: 600, background: 'var(--panel-2)' } : undefined}>
                  {fila.map((v, j) => <td key={j} className={typeof v === 'number' ? '' : 'l'}>{fmtCelda(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tabla && (
        <p className="muted small" style={{ margin: '10px 0 0' }}>
          {exacto
            ? 'Alcance y frecuencia del total vienen de Meta sin contar dos veces a la misma persona, igual que en Ads Manager.'
            : 'Alcance del total aproximado: incluye varias campañas o anuncios sueltos y Meta no permite quitar a las personas que vieron más de uno. En Ads Manager puede salir algo menor.'}
          {' '}Espectadores: Meta no entrega esta métrica a Windsor, por eso queda vacía.
        </p>
      )}
    </section>
  );
}

const seguro = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined);
function Enlaces({ a }: { a: Anuncio }) {
  const ig = seguro(a.enlaceInstagram);
  const fb = seguro(a.enlaceFacebook) ?? (!ig ? seguro(a.enlace) : undefined);
  if (!ig && !fb) return <span className="muted">—</span>;
  return (
    <span style={{ display: 'inline-flex', gap: 8 }}>
      {ig && <a href={ig} target="_blank" rel="noopener noreferrer">Instagram</a>}
      {fb && <a href={fb} target="_blank" rel="noopener noreferrer">Facebook</a>}
    </span>
  );
}
