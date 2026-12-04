/**
 * MOTOR DE RECOMENDACIONES
 * Todo sale de los resultados reales de los anuncios que le pases (un monitoreo, un cliente…).
 * Cada recomendación trae su evidencia y un nivel de confianza, para que se pueda revisar.
 */
import type { Anuncio, DetalleAnuncio, Segmentacion } from './tipos';

export type Confianza = 'alta' | 'media' | 'baja';
export interface Recomendacion {
  id: string;
  titulo: string;
  texto: string;
  evidencia: string[];
  confianza: Confianza;
}
export interface Segmento { nombre: string; gasto: number; resultados: number; costo: number | null; participacion: number }
export interface Analisis {
  tipoResultado: string;
  tiposDisponibles: { tipo: string; anuncios: number; inversion: number }[];
  anuncios: number;
  inversion: number;
  resultados: number;
  costoPorResultado: number | null;
  costoRango: [number, number] | null; // p25–p75 de los anuncios
  cpm: number | null;
  diarioSugerido: number | null;
  duracionSugerida: number | null;
  frecuenciaMax: number | null;
  publicos: { mejores: Segmento[]; peores: Segmento[]; porEdad: Segmento[]; porSexo: Segmento[] };
  regiones: { mejores: Segmento[]; peores: Segmento[]; metrica: string };
  ubicaciones: Segmento[];
  formatos: Segmento[];
  etiquetas: Segmento[];
  retencion: { p25: number; p50: number; p75: number; p100: number; tiempo: number } | null;
  referencia: { anuncio: Anuncio; costo: number; segmentacion: Segmentacion | null | undefined; formato?: string } | null;
  recomendaciones: Recomendacion[];
}

const $ = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? '—' : `$${v.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d })}`);
const num = (v: number) => Math.round(v).toLocaleString('es-MX');
const pct = (v: number) => `${Math.round(v * 100)}%`;
const div = (a: number, b: number) => (b > 0 ? a / b : null);

function cuantil(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const pos = (s.length - 1) * q, b = Math.floor(pos), r = pos - b;
  return s[b + 1] !== undefined ? s[b] + r * (s[b + 1] - s[b]) : s[b];
}

function diasActivo(d: DetalleAnuncio | undefined, inicioPeriodo: string, finPeriodo: string): number | null {
  const ini = Date.parse(d?.inicioConjunto || '') || Date.parse(inicioPeriodo);
  const finC = Date.parse(d?.finConjunto || '');
  const fin = Math.min(Number.isFinite(finC) ? finC : Date.now(), Date.parse(finPeriodo) + 86400000, Date.now());
  const a = Math.max(ini, Date.parse(inicioPeriodo));
  if (!Number.isFinite(a) || !Number.isFinite(fin) || fin <= a) return null;
  return Math.max(1, Math.round((fin - a) / 86400000));
}

function agrupar<T>(filas: T[], clave: (f: T) => string, gasto: (f: T) => number, res: (f: T) => number | null): Segmento[] {
  const m = new Map<string, { g: number; r: number; conR: boolean }>();
  for (const f of filas) {
    const k = clave(f);
    const x = m.get(k) ?? { g: 0, r: 0, conR: false };
    x.g += gasto(f);
    const r = res(f);
    if (r != null) { x.r += r; x.conR = true; }
    m.set(k, x);
  }
  const total = [...m.values()].reduce((s, x) => s + x.g, 0) || 1;
  return [...m.entries()].map(([nombre, x]) => ({ nombre, gasto: x.g, resultados: x.r, costo: x.conR ? div(x.g, x.r) : null, participacion: x.g / total }));
}

const PALABRAS_VACIAS = new Set(['DE', 'LA', 'EL', 'Y', 'EN', 'NUEVO', 'ANUNCIO', 'INTERACCION', 'INTERACCIÓN', 'COPIA', 'COPY']);
function etiquetasDe(nombre: string): string[] {
  return Array.from(new Set(nombre.toUpperCase().split(/[_\-\s|.]+/).filter((t) =>
    t.length >= 2 && !/^\d+$/.test(t) && !/^\d{1,2}(ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)/.test(t)
    && !/^(ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)$/.test(t) && !PALABRAS_VACIAS.has(t))));
}

export function analizar(
  todos: Anuncio[], detalles: Record<string, DetalleAnuncio>, rango: { inicio: string; fin: string }, tipoElegido?: string,
): Analisis | null {
  const conGasto = todos.filter((a) => a.inversion > 0);
  if (!conGasto.length) return null;

  // Solo se comparan anuncios con el mismo tipo de resultado (no se mezclan ThruPlays con alcance).
  const porTipo = new Map<string, { n: number; g: number }>();
  for (const a of conGasto) { const x = porTipo.get(a.tipoResultado) ?? { n: 0, g: 0 }; x.n++; x.g += a.inversion; porTipo.set(a.tipoResultado, x); }
  const tiposDisponibles = [...porTipo.entries()].map(([tipo, x]) => ({ tipo, anuncios: x.n, inversion: x.g })).sort((a, b) => b.inversion - a.inversion);
  const tipo = tipoElegido && porTipo.has(tipoElegido) ? tipoElegido : tiposDisponibles[0].tipo;
  const ads = conGasto.filter((a) => a.tipoResultado === tipo);
  const res = (a: Anuncio) => a.resultados;
  const etq = tipo === 'Alcance' ? 'persona alcanzada' : tipo === 'ThruPlay' ? 'ThruPlay' : tipo === 'Lead' ? 'lead' : tipo === 'Conversación' ? 'conversación' : 'resultado';
  const etqs = tipo === 'Alcance' ? 'personas alcanzadas' : tipo === 'ThruPlay' ? 'ThruPlays' : tipo === 'Lead' ? 'leads' : tipo === 'Conversación' ? 'conversaciones' : 'resultados';

  const inversion = ads.reduce((s, a) => s + a.inversion, 0);
  const resultados = ads.reduce((s, a) => s + res(a), 0);
  const impresiones = ads.reduce((s, a) => s + a.impresiones, 0);
  const cpr = div(inversion, resultados);
  const minGasto = Math.max(100, inversion * 0.02);
  const evaluables = ads.filter((a) => a.inversion >= minGasto && res(a) > 0);
  const costos = evaluables.map((a) => a.inversion / res(a));
  const costoRango: [number, number] | null = costos.length >= 3 ? [cuantil(costos, 0.25), cuantil(costos, 0.75)] : null;
  const confGlobal: Confianza = evaluables.length >= 6 && inversion >= 10000 ? 'alta' : evaluables.length >= 3 && inversion >= 3000 ? 'media' : 'baja';
  const recs: Recomendacion[] = [];

  /* Costos */
  recs.push({
    id: 'costo', titulo: 'Costo esperado',
    texto: costoRango
      ? `Con este tipo de contenido, planea entre ${$(costoRango[0], 3)} y ${$(costoRango[1], 3)} por ${etq}. El promedio de lo seleccionado es ${$(cpr, 3)}.`
      : `El costo promedio fue ${$(cpr, 3)} por ${etq}. Hay pocos anuncios comparables para dar un rango.`,
    evidencia: [`${ads.length} anuncios de ${etqs}`, `${$(inversion)} invertidos`, `${num(resultados)} ${etqs}`, `CPM ${$(impresiones ? (inversion / impresiones) * 1000 : null)}`],
    confianza: confGlobal,
  });

  /* Presupuesto diario y duración */
  const orden = [...evaluables].sort((a, b) => a.inversion / res(a) - b.inversion / res(b));
  const mitad = orden.slice(0, Math.max(1, Math.ceil(orden.length / 2)));
  const dias = mitad.map((a) => diasActivo(detalles[a.id], rango.inicio, rango.fin)).filter((x): x is number => x != null);
  const diarios = mitad.map((a) => { const d = diasActivo(detalles[a.id], rango.inicio, rango.fin); return d ? a.inversion / d : null; }).filter((x): x is number => x != null);
  const duracionSugerida = dias.length ? Math.round(cuantil(dias, 0.5)) : null;
  const diarioSugerido = diarios.length ? Math.round(cuantil(diarios, 0.5) / 50) * 50 || Math.round(cuantil(diarios, 0.5)) : null;
  if (duracionSugerida && diarioSugerido) {
    const cortos = evaluables.filter((a) => (diasActivo(detalles[a.id], rango.inicio, rango.fin) ?? 0) <= duracionSugerida);
    const largos = evaluables.filter((a) => (diasActivo(detalles[a.id], rango.inicio, rango.fin) ?? 0) > duracionSugerida);
    const cc = div(cortos.reduce((s, a) => s + a.inversion, 0), cortos.reduce((s, a) => s + res(a), 0));
    const cl = div(largos.reduce((s, a) => s + a.inversion, 0), largos.reduce((s, a) => s + res(a), 0));
    recs.push({
      id: 'presupuesto', titulo: 'Presupuesto diario y duración',
      texto: `Tus anuncios más eficientes gastaron cerca de ${$(diarioSugerido, 0)} al día durante unos ${duracionSugerida} días. Úsalo como punto de partida.`
        + (cc && cl ? (cl > cc * 1.15 ? ` Los que duraron más de ${duracionSugerida} días salieron ${pct(cl / cc - 1)} más caros: conviene rotar el contenido antes.` : cl < cc * 0.9 ? ` Los que duraron más salieron más baratos: puedes extender la duración.` : '') : ''),
      evidencia: [`Mitad más eficiente: ${mitad.length} anuncios`, cc ? `≤ ${duracionSugerida} días: ${$(cc, 3)} por ${etq}` : '', cl ? `> ${duracionSugerida} días: ${$(cl, 3)} por ${etq}` : ''].filter(Boolean),
      confianza: mitad.length >= 4 ? confGlobal : 'baja',
    });
  }

  /* Frecuencia */
  const tramos: [string, number, number][] = [['menos de 1.5', 0, 1.5], ['1.5 a 2', 1.5, 2], ['2 a 3', 2, 3], ['más de 3', 3, 99]];
  const porFrec = tramos.map(([nombre, a, b]) => {
    const xs = evaluables.filter((x) => x.frecuencia >= a && x.frecuencia < b);
    return { nombre, a, b, n: xs.length, costo: div(xs.reduce((s, x) => s + x.inversion, 0), xs.reduce((s, x) => s + res(x), 0)) };
  }).filter((t) => t.n > 0 && t.costo != null);
  let frecuenciaMax: number | null = null;
  if (porFrec.length >= 2) {
    const mejor = Math.min(...porFrec.map((t) => t.costo!));
    const malo = porFrec.find((t) => t.costo! > mejor * 1.2 && t.a >= 1.5);
    frecuenciaMax = malo ? malo.a : null;
    recs.push({
      id: 'frecuencia', titulo: 'Frecuencia (saturación)',
      texto: malo ? `Cuando la frecuencia pasa de ${malo.a}, el costo sube. Cambia el creativo o amplía el público al acercarte a ${malo.a} impactos por persona.`
        : 'No se ve saturación en la frecuencia que han tenido tus anuncios; puedes sostener la pauta sin cambiar creativos tan seguido.',
      evidencia: porFrec.map((t) => `Frecuencia ${t.nombre}: ${$(t.costo, 3)} (${t.n} anuncios)`),
      confianza: porFrec.reduce((s, t) => s + t.n, 0) >= 6 ? 'media' : 'baja',
    });
  }

  /* Públicos por edad y sexo */
  const filasD = ads.flatMap((a) => (detalles[a.id]?.desglose ?? []).filter((f) => f.edad !== 'Unknown' && f.sexo !== 'Sin dato'));
  const segs = agrupar(filasD, (f) => `${f.sexo} ${f.edad}`, (f) => f.gasto, (f) => f.resultados).filter((s) => s.participacion >= 0.03 && s.costo != null);
  const porEdad = agrupar(filasD, (f) => f.edad, (f) => f.gasto, (f) => f.resultados).filter((s) => s.costo != null).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const porSexo = agrupar(filasD, (f) => f.sexo, (f) => f.gasto, (f) => f.resultados).filter((s) => s.costo != null);
  const segOrd = [...segs].sort((a, b) => a.costo! - b.costo!);
  const medSeg = segOrd.length ? cuantil(segOrd.map((x) => x.costo!), 0.5) : 0;
  const publicos = { mejores: segOrd.slice(0, 3), peores: segOrd.length > 4 ? segOrd.slice(-2).reverse().filter((x) => x.costo! > medSeg * 1.1) : [], porEdad, porSexo };
  if (segOrd.length >= 3) {
    const mejorEdad = [...porEdad].sort((a, b) => a.costo! - b.costo!)[0];
    recs.push({
      id: 'publico', titulo: 'Público (edad y sexo)',
      texto: `Los segmentos más baratos fueron ${publicos.mejores.map((s) => s.nombre).join(', ')}. ${publicos.peores.length ? `Los más caros: ${publicos.peores.map((s) => s.nombre).join(' y ')}; considera excluirlos o bajarles peso si el objetivo lo permite.` : ''} ${mejorEdad ? `Por edad, ${mejorEdad.nombre} es el rango más eficiente.` : ''}`.trim(),
      evidencia: [...publicos.mejores.map((s) => `${s.nombre}: ${$(s.costo, 3)} (${pct(s.participacion)} del gasto)`), ...publicos.peores.map((s) => `${s.nombre}: ${$(s.costo, 3)}`)],
      confianza: filasD.length >= 40 ? confGlobal : 'baja',
    });
  }

  /* Regiones */
  const filasR = ads.flatMap((a) => (detalles[a.id]?.regiones ?? []).filter((r) => r.region !== 'Unknown'));
  const conRes = filasR.some((r) => r.resultados != null);
  const regsAll = agrupar(filasR, (r) => r.region, (r) => r.gasto, (r) => (conRes ? r.resultados : r.alcance / 1000)).filter((s) => s.participacion >= 0.02 && s.costo != null);
  const regOrd = [...regsAll].sort((a, b) => a.costo! - b.costo!);
  const metricaRegion = conRes ? `por ${etq}` : 'por 1,000 alcanzadas';
  const medReg = regOrd.length ? cuantil(regOrd.map((x) => x.costo!), 0.5) : 0;
  const regiones = { mejores: regOrd.slice(0, 3), peores: regOrd.length > 3 ? regOrd.slice(-2).reverse().filter((x) => x.costo! > medReg * 1.1) : [], metrica: metricaRegion };
  if (regOrd.length >= 2) {
    recs.push({
      id: 'regiones', titulo: 'Regiones',
      texto: regOrd.length === 1 ? `Casi todo el gasto fue en ${regOrd[0].nombre}.` : `Donde más rinde el presupuesto: ${regiones.mejores.map((s) => s.nombre).join(', ')}.${regiones.peores.length ? ` Más caro: ${regiones.peores.map((s) => s.nombre).join(' y ')}.` : ''}`,
      evidencia: regOrd.slice(0, 6).map((s) => `${s.nombre}: ${$(s.costo, 3)} ${metricaRegion} (${pct(s.participacion)} del gasto)`),
      confianza: regOrd.length >= 4 ? 'media' : 'baja',
    });
  }

  /* Plataformas y ubicaciones */
  const filasU = ads.flatMap((a) => detalles[a.id]?.ubicaciones ?? []);
  const ubicaciones = agrupar(filasU, (u) => `${u.plataforma} · ${u.posicion}`, (u) => u.gasto, (u) => u.resultados).filter((s) => s.participacion >= 0.02 && s.costo != null).sort((a, b) => a.costo! - b.costo!);
  if (ubicaciones.length >= 2) {
    const mejor = ubicaciones[0], peor = ubicaciones[ubicaciones.length - 1];
    recs.push({
      id: 'ubicaciones', titulo: 'Plataformas y ubicaciones',
      texto: `${mejor.nombre} es donde sale más barato cada ${etq} (${$(mejor.costo, 3)}). ${peor.costo! > mejor.costo! * 1.5 ? `${peor.nombre} cuesta ${pct(peor.costo! / mejor.costo! - 1)} más; si buscas eficiencia, dale menos peso.` : 'Las demás ubicaciones están en un rango parecido.'}`,
      evidencia: ubicaciones.slice(0, 6).map((s) => `${s.nombre}: ${$(s.costo, 3)} (${pct(s.participacion)} del gasto)`),
      confianza: filasU.length >= 10 ? 'media' : 'baja',
    });
  }

  /* Tipo de contenido */
  const FORMATO: Record<string, string> = { VIDEO: 'Video', PHOTO: 'Imagen', SHARE: 'Enlace / carrusel', STATUS: 'Texto', OFFER: 'Oferta', APPLICATION: 'App' };
  const formatos = agrupar(ads, (a) => FORMATO[detalles[a.id]?.formato ?? ''] ?? (detalles[a.id]?.formato || 'Sin dato'), (a) => a.inversion, res).filter((s) => s.costo != null).sort((a, b) => a.costo! - b.costo!);
  const tagsPorAnuncio = ads.map((a) => ({ a, t: etiquetasDe(a.nombre) }));
  const cuenta = new Map<string, number>();
  for (const x of tagsPorAnuncio) for (const t of x.t) cuenta.set(t, (cuenta.get(t) ?? 0) + 1);
  const firmas = new Set<string>();
  const utiles = [...cuenta.entries()].filter(([, c]) => c >= 2 && c < ads.length).map(([t]) => t).filter((t) => {
    const firma = tagsPorAnuncio.filter((x) => x.t.includes(t)).map((x) => x.a.id).sort().join(',');
    if (firmas.has(firma)) return false; // misma lista de anuncios que otra palabra: no aporta nada nuevo
    firmas.add(firma); return true;
  });
  const etiquetas = agrupar(tagsPorAnuncio.flatMap((x) => x.t.filter((t) => utiles.includes(t)).map((t) => ({ t, a: x.a }))), (x) => x.t, (x) => x.a.inversion, (x) => res(x.a))
    .filter((s) => s.costo != null).sort((a, b) => a.costo! - b.costo!);
  const conVideo = ads.map((a) => detalles[a.id]?.video).filter((v) => v && v.reproducciones > 0 && v.p25 > 0) as NonNullable<DetalleAnuncio['video']>[];
  const rep = conVideo.reduce((s, v) => s + v.reproducciones, 0);
  const retencion = rep ? {
    p25: conVideo.reduce((s, v) => s + v.p25, 0) / rep, p50: conVideo.reduce((s, v) => s + v.p50, 0) / rep,
    p75: conVideo.reduce((s, v) => s + v.p75, 0) / rep, p100: conVideo.reduce((s, v) => s + v.p100, 0) / rep,
    tiempo: conVideo.reduce((s, v) => s + v.tiempoPromedio * v.reproducciones, 0) / rep,
  } : null;
  const partesContenido: string[] = [];
  if (formatos.length >= 2) partesContenido.push(`El formato más eficiente fue ${formatos[0].nombre} (${$(formatos[0].costo, 3)} por ${etq}).`);
  else if (formatos.length === 1) partesContenido.push(`Todo lo seleccionado es ${formatos[0].nombre.toLowerCase()}.`);
  if (etiquetas.length >= 2 && etiquetas[0].costo! < etiquetas[etiquetas.length - 1].costo! * 0.9) partesContenido.push(`Por el nombre de los anuncios, lo que mejor funcionó fue "${etiquetas[0].nombre}"${etiquetas[1] ? ` y "${etiquetas[1].nombre}"` : ''}; lo que menos, "${etiquetas[etiquetas.length - 1].nombre}".`);
  if (retencion) partesContenido.push(retencion.p50 < 0.25 ? `Solo ${pct(retencion.p50)} de las reproducciones llega a la mitad del video y el promedio es de ${retencion.tiempo.toFixed(1)} s: pon el mensaje principal en los primeros 3 segundos y prueba versiones más cortas.` : `${pct(retencion.p50)} de las reproducciones llega a la mitad del video (promedio ${retencion.tiempo.toFixed(1)} s): la duración de tus videos está funcionando.`);
  if (partesContenido.length) {
    recs.push({
      id: 'contenido', titulo: 'Tipo de contenido', texto: partesContenido.join(' '),
      evidencia: [...formatos.map((s) => `${s.nombre}: ${$(s.costo, 3)} (${pct(s.participacion)} del gasto)`), ...etiquetas.slice(0, 5).map((s) => `"${s.nombre}": ${$(s.costo, 3)}`),
        ...(retencion ? [`Retención: 25% ${pct(retencion.p25)} · 50% ${pct(retencion.p50)} · 75% ${pct(retencion.p75)} · 100% ${pct(retencion.p100)}`] : [])],
      confianza: ads.length >= 6 ? 'media' : 'baja',
    });
  }

  /* Segmentación de referencia */
  const mejorAd = orden[0];
  const referencia = mejorAd ? { anuncio: mejorAd, costo: mejorAd.inversion / res(mejorAd), segmentacion: detalles[mejorAd.id]?.segmentacion, formato: FORMATO[detalles[mejorAd.id]?.formato ?? ''] } : null;
  if (referencia?.segmentacion) {
    const s = referencia.segmentacion;
    recs.push({
      id: 'segmentacion', titulo: 'Segmentación de referencia',
      texto: `Replica la segmentación de tu anuncio más eficiente, "${mejorAd.nombre}" (${$(referencia.costo, 3)} por ${etq}).`,
      evidencia: [
        `Edad: ${s.edadMin ?? 18}–${s.edadMax ?? '65+'} · ${s.generos}`,
        s.lugares.length ? `Lugares: ${s.lugares.slice(0, 6).join(', ')}${s.lugares.length > 6 ? '…' : ''}` : '',
        s.audiencias.length ? `Audiencias: ${s.audiencias.join(', ')}` : '',
        s.excluidas.length ? `Excluye: ${s.excluidas.join(', ')}` : '',
        s.intereses.length ? `Intereses: ${s.intereses.slice(0, 8).join(', ')}` : 'Sin intereses (segmentación amplia)',
        s.plataformas.length ? `Plataformas: ${s.plataformas.join(', ')}` : '',
        s.advantage != null ? `Público Advantage+: ${s.advantage ? 'activado' : 'desactivado'}` : '',
      ].filter(Boolean),
      confianza: evaluables.length >= 3 ? 'media' : 'baja',
    });
  }

  return {
    tipoResultado: tipo, tiposDisponibles, anuncios: ads.length, inversion, resultados, costoPorResultado: cpr, costoRango,
    cpm: impresiones ? (inversion / impresiones) * 1000 : null, diarioSugerido, duracionSugerida, frecuenciaMax,
    publicos, regiones, ubicaciones, formatos, etiquetas, retencion, referencia, recomendaciones: recs,
  };
}

/** Resultados esperados para un presupuesto, usando el rango de costos del análisis. */
export function estimar(a: Analisis, presupuesto: number): { bajo: number; medio: number; alto: number } | null {
  if (!a.costoPorResultado || presupuesto <= 0) return null;
  const [p25, p75] = a.costoRango ?? [a.costoPorResultado * 0.8, a.costoPorResultado * 1.25];
  return { bajo: presupuesto / p75, medio: presupuesto / a.costoPorResultado, alto: presupuesto / p25 };
}
