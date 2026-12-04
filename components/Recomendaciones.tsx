'use client';
import { useMemo, useState } from 'react';
import type { Anuncio, DetalleAnuncio, Periodo } from '@/lib/tipos';
import { analizar, type Analisis, type Confianza, type Segmento } from '@/lib/recomendaciones';
import { fechasPeriodo } from '@/lib/defaults';
import { fint, fmt } from '@/lib/logica';
import { Tile } from './ui';

const ETQ_CONF: Record<Confianza, [string, string]> = { alta: ['Confianza alta', 'ok'], media: ['Confianza media', 'warn'], baja: ['Pocos datos', ''] };

function TablaSeg({ titulo, filas, metrica }: { titulo: string; filas: Segmento[]; metrica: string }) {
  if (!filas.length) return null;
  const min = Math.min(...filas.map((f) => f.costo ?? Infinity));
  return (
    <div>
      <h3>{titulo}</h3>
      <div className="tw">
        <table>
          <thead><tr><th className="l">Segmento</th><th>Gasto</th><th>% del gasto</th><th>Costo {metrica}</th></tr></thead>
          <tbody>{filas.map((f) => (
            <tr key={f.nombre}><td className="l">{f.nombre}</td><td>{fmt(f.gasto)}</td><td>{Math.round(f.participacion * 100)}%</td>
              <td className={f.costo === min ? 'num' : 'num'} style={f.costo === min ? { color: 'var(--ok)', fontWeight: 600 } : undefined}>{fmt(f.costo, 3)}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

export function useAnalisis(anuncios: Anuncio[], detalles: Record<string, DetalleAnuncio>, periodo: Periodo, tipo?: string): Analisis | null {
  return useMemo(() => analizar(anuncios, detalles, fechasPeriodo(periodo), tipo), [anuncios, detalles, periodo, tipo]);
}

export default function Recomendaciones({ anuncios, detalles, periodo }: { anuncios: Anuncio[]; detalles: Record<string, DetalleAnuncio>; periodo: Periodo }) {
  const [tipo, setTipo] = useState<string | undefined>();
  const a = useAnalisis(anuncios, detalles, periodo, tipo);
  if (!a) return <div className="card vacio">No hay anuncios con inversión en este periodo para analizar.</div>;
  const etq = a.tipoResultado === 'Alcance' ? 'persona alcanzada' : a.tipoResultado;

  return (
    <div>
      {a.tiposDisponibles.length > 1 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="small muted" style={{ marginBottom: 8 }}>Tus anuncios buscan resultados distintos; las recomendaciones se calculan por tipo para no mezclar costos.</div>
          <div className="lista-chips">
            {a.tiposDisponibles.map((t) => (
              <button key={t.tipo} className={`chip${t.tipo === a.tipoResultado ? ' on' : ''}`} onClick={() => setTipo(t.tipo)}>{t.tipo} · {t.anuncios} anuncios</button>
            ))}
          </div>
        </div>
      )}

      <div className="tiles">
        <Tile label={`Costo por ${etq}`} value={fmt(a.costoPorResultado, 3)} note={a.costoRango ? `Rango normal ${fmt(a.costoRango[0], 3)} – ${fmt(a.costoRango[1], 3)}` : 'Pocos anuncios para dar rango'} />
        <Tile label="CPM" value={fmt(a.cpm)} />
        <Tile label="Presupuesto diario sugerido" value={a.diarioSugerido ? fmt(a.diarioSugerido, 0) : '—'} note="Lo que gastaron tus anuncios más eficientes" />
        <Tile label="Duración sugerida" value={a.duracionSugerida ? `${a.duracionSugerida} días` : '—'} />
        <Tile label="Frecuencia máxima" value={a.frecuenciaMax ? `${a.frecuenciaMax}` : 'Sin saturación'} note={a.frecuenciaMax ? 'A partir de aquí sube el costo' : undefined} />
        <Tile label="Base del análisis" value={`${a.anuncios} anuncios`} note={`${fmt(a.inversion, 0)} · ${fint(a.resultados)} resultados`} />
      </div>

      {a.recomendaciones.map((r) => (
        <section key={r.id} className="card">
          <div className="card-h" style={{ marginBottom: 6 }}>
            <h2>{r.titulo}</h2>
            <span className={`tag ${ETQ_CONF[r.confianza][1]}`}>{ETQ_CONF[r.confianza][0]}</span>
          </div>
          <p style={{ margin: '0 0 8px', lineHeight: 1.55 }}>{r.texto}</p>
          {r.evidencia.length > 0 && <ul className="small muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>{r.evidencia.map((e, i) => <li key={i}>{e}</li>)}</ul>}
        </section>
      ))}

      <section className="card">
        <h2>Detalle de segmentos</h2>
        <p className="muted small" style={{ marginTop: 0 }}>En verde, el más barato de cada tabla. Solo se muestran segmentos con al menos 2–3 % del gasto.</p>
        <div className="grid2" style={{ marginTop: 10 }}>
          <TablaSeg titulo="Por edad" filas={a.publicos.porEdad} metrica={`por ${etq}`} />
          <TablaSeg titulo="Por sexo" filas={a.publicos.porSexo} metrica={`por ${etq}`} />
          <TablaSeg titulo="Regiones" filas={[...a.regiones.mejores, ...a.regiones.peores]} metrica={a.regiones.metrica} />
          <TablaSeg titulo="Plataformas y ubicaciones" filas={a.ubicaciones} metrica={`por ${etq}`} />
          <TablaSeg titulo="Formato" filas={a.formatos} metrica={`por ${etq}`} />
          <TablaSeg titulo="Palabras en el nombre del anuncio" filas={a.etiquetas.slice(0, 10)} metrica={`por ${etq}`} />
        </div>
      </section>
      <p className="ayuda">Las recomendaciones salen solo de los resultados de estos anuncios en el periodo elegido. Con más historial (más días y más anuncios) son más confiables.</p>
    </div>
  );
}
