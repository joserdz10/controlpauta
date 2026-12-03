/**
 * Formato "Ads Manager" (igual al archivo de Campañas de Economía):
 * 47 columnas, una fila por anuncio × edad × sexo, y una fila de totales arriba.
 */
import type { Anuncio, DetalleAnuncio, FilaDesglose } from './tipos';

type Celda = string | number | null;
type Ctx = { a: Anuncio; d: DetalleAnuncio; f: FilaDesglose };

const SEXO: Record<FilaDesglose['sexo'], string> = { Hombre: 'male', Mujer: 'female', 'Sin dato': 'unknown' };
const div = (x: number, y: number) => (y ? x / y : null);

export function columnas(moneda: string): { titulo: string; valor: (c: Ctx) => Celda }[] {
  return [
    { titulo: 'Nombre del anuncio', valor: ({ a }) => a.nombre },
    { titulo: 'Nombre de la campaña', valor: ({ a }) => a.campana },
    { titulo: 'Edad', valor: ({ f }) => f.edad },
    { titulo: 'Sexo', valor: ({ f }) => SEXO[f.sexo] ?? 'unknown' },
    { titulo: 'Objetivo', valor: ({ d }) => d.ficha?.objetivoCodigo ?? '' },
    { titulo: 'Identificador de la campaña', valor: ({ d }) => d.ficha?.campanaId ?? '' },
    { titulo: 'Nombre de la página', valor: ({ a }) => a.pagina },
    { titulo: 'Nombre del conjunto de anuncios', valor: ({ a, d }) => d.ficha?.conjunto || a.conjunto },
    { titulo: 'Identificador del conjunto de anuncios', valor: ({ d }) => d.ficha?.conjuntoId ?? '' },
    { titulo: 'Identificador del anuncio', valor: ({ a }) => a.id },
    { titulo: 'Identificador de la página', valor: ({ a, d }) => d.ficha?.paginaId || a.paginaId || '' },
    { titulo: 'Estado de la entrega', valor: ({ d }) => d.ficha?.estadoEntrega ?? '' },
    { titulo: 'Nivel de la entrega', valor: () => 'ad' },
    { titulo: 'Configuración de atribución', valor: ({ d }) => d.ficha?.atribucion ?? '' },
    { titulo: 'Tipo de resultado', valor: ({ d }) => d.tipoResultado },
    { titulo: 'Resultados', valor: ({ f }) => f.resultados },
    { titulo: 'Costo por resultado', valor: ({ f }) => div(f.gasto, f.resultados) },
    { titulo: `Monto gastado (${moneda})`, valor: ({ f }) => f.gasto },
    { titulo: 'Impresiones', valor: ({ f }) => f.impresiones },
    { titulo: 'Alcance', valor: ({ f }) => f.alcance },
    { titulo: 'Clasificación de calidad', valor: ({ a }) => a.calidad?.calidad ?? '' },
    { titulo: 'Clasificación del porcentaje de interacción', valor: ({ a }) => a.calidad?.interaccion ?? '' },
    { titulo: 'Clasificación del porcentaje de conversiones', valor: ({ a }) => a.calidad?.conversion ?? '' },
    { titulo: 'Nombre del conjunto de anuncios', valor: ({ a, d }) => d.ficha?.conjunto || a.conjunto },
    { titulo: 'Frecuencia', valor: ({ f }) => f.frecuencia ?? div(f.impresiones, f.alcance) },
    { titulo: 'CPM (costo por mil impresiones)', valor: ({ f }) => (f.impresiones ? (f.gasto / f.impresiones) * 1000 : null) },
    { titulo: 'Espectadores', valor: ({ f }) => f.espectadores ?? null },
    { titulo: 'Tiempo promedio de reproducción del video', valor: ({ f }) => f.tiempoPromedio ?? null },
    { titulo: 'Reproducciones de video hasta el 25%', valor: ({ f }) => f.p25 ?? null },
    { titulo: 'Reproducciones de video hasta el 50%', valor: ({ f }) => f.p50 ?? null },
    { titulo: 'Reproducciones de video hasta el 75%', valor: ({ f }) => f.p75 ?? null },
    { titulo: 'Reproducciones de video hasta el 95%', valor: ({ f }) => f.p95 ?? null },
    { titulo: 'Reproducciones de video hasta el 100%', valor: ({ f }) => f.p100 ?? null },
    { titulo: 'ThruPlays de 15\u00a0segundos', valor: ({ f }) => f.thruplays ?? null },
    { titulo: 'Reproducciones de video', valor: ({ f }) => f.reproducciones ?? null },
    { titulo: 'Entrega de la campaña', valor: ({ d }) => d.ficha?.entregaCampana ?? '' },
    { titulo: 'Presupuesto de la campaña', valor: ({ d }) => d.ficha?.presupuestoCampana ?? '' },
    { titulo: 'Tipo de presupuesto de la campaña', valor: ({ d }) => d.ficha?.tipoPresupuestoCampana ?? '' },
    { titulo: 'Nombre de la cuenta', valor: ({ d }) => d.ficha?.cuentaNombre ?? '' },
    { titulo: 'Identificador de la cuenta', valor: ({ a, d }) => d.ficha?.cuentaId || a.cuentaId },
    { titulo: 'Objetivo', valor: ({ d }) => d.ficha?.objetivoCodigo ?? '' },
    { titulo: 'Inicio del informe', valor: ({ d }) => d.inicio },
    { titulo: 'Fin del informe', valor: ({ d }) => d.fin },
    { titulo: 'Tipo de compra', valor: ({ d }) => d.ficha?.tipoCompra ?? '' },
    { titulo: 'Presupuesto del conjunto de anuncios', valor: ({ d }) => d.ficha?.presupuestoConjunto ?? '' },
    { titulo: 'Tipo de presupuesto del conjunto de anuncios', valor: ({ d }) => d.ficha?.tipoPresupuestoConjunto ?? '' },
    { titulo: 'Enlace', valor: ({ a, d }) => d.enlace || a.enlace || '' },
  ];
}

const ORDEN_EDAD = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+', 'Unknown'];
const ORDEN_SEXO = ['Hombre', 'Mujer', 'Sin dato'];

/** Filas del formato: [encabezados, totales, ...detalle]. */
export function tablaAdsManager(anuncios: Anuncio[], detalles: Record<string, DetalleAnuncio>, moneda = 'MXN'): Celda[][] {
  const cols = columnas(moneda);
  const filas: Celda[][] = [];
  const t = { res: 0, gasto: 0, imp: 0, esp: 0, p25: 0, p50: 0, p75: 0, p95: 0, p100: 0, thru: 0, rep: 0, tiempoPond: 0 };
  let inicio = '', fin = '';

  for (const a of anuncios) {
    const d = detalles[a.id];
    if (!d?.desglose?.length) continue;
    if (d.inicio && (!inicio || d.inicio < inicio)) inicio = d.inicio;
    if (d.fin && d.fin > fin) fin = d.fin;
    const orden = [...d.desglose].sort((x, y) => ORDEN_EDAD.indexOf(x.edad) - ORDEN_EDAD.indexOf(y.edad) || ORDEN_SEXO.indexOf(x.sexo) - ORDEN_SEXO.indexOf(y.sexo));
    for (const f of orden) {
      filas.push(cols.map((c) => c.valor({ a, d, f })));
      t.res += f.resultados; t.gasto += f.gasto; t.imp += f.impresiones; t.esp += f.espectadores ?? 0;
      t.p25 += f.p25 ?? 0; t.p50 += f.p50 ?? 0; t.p75 += f.p75 ?? 0; t.p95 += f.p95 ?? 0; t.p100 += f.p100 ?? 0;
      t.thru += f.thruplays ?? 0; t.rep += f.reproducciones ?? 0; t.tiempoPond += (f.tiempoPromedio ?? 0) * (f.reproducciones ?? 0);
    }
  }

  // Fila de totales, como en Ads Manager. Alcance y frecuencia quedan vacíos:
  // el alcance total no es la suma (una persona puede ver varios anuncios).
  const tipos = new Set(anuncios.map((a) => detalles[a.id]?.tipoResultado).filter(Boolean));
  const tot: Celda[] = cols.map(() => '');
  const pon = (titulo: string, v: Celda) => { const i = cols.findIndex((c) => c.titulo === titulo); if (i >= 0) tot[i] = v; };
  pon('Tipo de resultado', tipos.size === 1 ? [...tipos][0]! : 'Varios');
  pon('Resultados', t.res); pon('Costo por resultado', div(t.gasto, t.res)); pon(`Monto gastado (${moneda})`, Math.round(t.gasto * 100) / 100);
  pon('Impresiones', t.imp); pon('CPM (costo por mil impresiones)', t.imp ? (t.gasto / t.imp) * 1000 : null); pon('Espectadores', t.esp);
  pon('Tiempo promedio de reproducción del video', t.rep ? Math.round((t.tiempoPond / t.rep) * 10) / 10 : null);
  pon('Reproducciones de video hasta el 25%', t.p25); pon('Reproducciones de video hasta el 50%', t.p50); pon('Reproducciones de video hasta el 75%', t.p75);
  pon('Reproducciones de video hasta el 95%', t.p95); pon('Reproducciones de video hasta el 100%', t.p100);
  pon('ThruPlays de 15\u00a0segundos', t.thru); pon('Reproducciones de video', t.rep);
  pon('Inicio del informe', inicio); pon('Fin del informe', fin);

  return [cols.map((c) => c.titulo), tot, ...filas];
}

export function descargarCSV(tabla: Celda[][], nombre: string) {
  const esc = (v: Celda) => {
    if (v == null) return '';
    const s = typeof v === 'number' ? String(Math.round(v * 1e8) / 1e8) : v;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const texto = '﻿' + tabla.map((r) => r.map(esc).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  a.download = `${nombre}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
