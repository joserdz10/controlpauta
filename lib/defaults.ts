import type { Configuracion, CuentaPublicitaria, Periodo, PeriodoFijo, PlantillaReporte } from './tipos';

export const PERIODOS: Record<PeriodoFijo, string> = {
  last_7d: 'Últimos 7 días',
  last_14d: 'Últimos 14 días',
  last_30d: 'Últimos 30 días',
  last_90d: 'Últimos 90 días',
  this_monthT: 'Este mes',
};
export const FRASE_PERIODO: Record<PeriodoFijo, string> = {
  last_7d: 'los últimos 7 días', last_14d: 'los últimos 14 días', last_30d: 'los últimos 30 días', last_90d: 'los últimos 90 días', this_monthT: 'lo que va del mes',
};
/** Hoy en CDMX (YYYY-MM-DD). */
export const hoyMx = () => new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);

const RE_RANGO = /^rango_(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/;
const fechaValida = (f: string) => !Number.isNaN(Date.parse(`${f}T00:00:00Z`)) && new Date(`${f}T00:00:00Z`).toISOString().slice(0, 10) === f;

/** Rango elegido a mano: fechas reales, inicio ≤ fin ≤ hoy, máximo 366 días. */
export function leerRango(p: unknown): { inicio: string; fin: string } | null {
  const m = typeof p === 'string' ? RE_RANGO.exec(p) : null;
  if (!m) return null;
  const [, inicio, fin] = m as unknown as [string, string, string];
  if (!fechaValida(inicio) || !fechaValida(fin) || inicio > fin || fin > hoyMx()) return null;
  if ((Date.parse(fin) - Date.parse(inicio)) / 864e5 > 365) return null;
  return { inicio, fin };
}
export const esRango = (p: unknown): p is `rango_${string}` => leerRango(p) !== null;
export const rango = (inicio: string, fin: string): Periodo => `rango_${inicio}_${fin}`;
export const esPeriodo = (p: unknown): p is Periodo => (typeof p === 'string' && p in PERIODOS) || esRango(p);

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const partes = (f: string) => ({ d: Number(f.slice(8, 10)), m: Number(f.slice(5, 7)) - 1, a: f.slice(0, 4) });

/** Nombre corto para menús y encabezados: "Últimos 30 días" o "1 nov – 30 nov 2026". */
export function nombrePeriodo(p: Periodo): string {
  const r = leerRango(p);
  if (!r) return PERIODOS[p as PeriodoFijo] ?? String(p);
  const i = partes(r.inicio), f = partes(r.fin);
  return `${i.d} ${MES[i.m]}${i.a !== f.a ? ` ${i.a}` : ''} – ${f.d} ${MES[f.m]} ${f.a}`;
}
/** Frase para textos: "los últimos 30 días" o "del 1 al 30 de noviembre de 2026". */
export function frasePeriodo(p: Periodo): string {
  const r = leerRango(p);
  if (!r) return FRASE_PERIODO[p as PeriodoFijo] ?? String(p);
  const i = partes(r.inicio), f = partes(r.fin);
  if (i.m === f.m && i.a === f.a) return `del ${i.d} al ${f.d} de ${MES_LARGO[f.m]} de ${f.a}`;
  return `del ${i.d} de ${MES_LARGO[i.m]}${i.a !== f.a ? ` de ${i.a}` : ''} al ${f.d} de ${MES_LARGO[f.m]} de ${f.a}`;
}

export const PLANTILLAS_INICIALES: PlantillaReporte[] = [
  { id: 'p-video', nombre: 'Video / ThruPlay (formato Economía)', metricaPrincipal: 'thruplays', secciones: ['resumen', 'edadSexo', 'video', 'calidad', 'anuncios', 'enlaces'] },
  { id: 'p-alcance', nombre: 'Alcance', metricaPrincipal: 'alcance', secciones: ['resumen', 'edadSexo', 'anuncios', 'enlaces'] },
  { id: 'p-resultados', nombre: 'Resultados (leads / mensajes)', metricaPrincipal: 'resultados', secciones: ['resumen', 'edadSexo', 'calidad', 'anuncios', 'enlaces'] },
];

export const CONFIG_INICIAL: Omit<Configuracion, 'windsorConectado' | 'metaConectado'> = {
  agencia: 'Pautas',
  colorMarca: '#3d5afe',
  convencionNombres: 'CLIENTE_OBJETIVO_TEMA_FECHAS_PAGINA',
  sincronizacionHora: '03:00',
};

/** Cuentas conocidas; la sincronización agrega cualquier otra que aparezca en Windsor. */
export const CUENTAS_INICIALES: Pick<CuentaPublicitaria, 'id' | 'nombre'>[] = [
  { id: '2044815135900487', nombre: 'NL2024' },
  { id: '508633923464174', nombre: 'Tam3' },
  { id: '964092628409213', nombre: '2024Campañas' },
  { id: '176930541782442', nombre: 'HN' },
  { id: '826043057927171', nombre: 'N70 Tamaulipas 2 Vieja (Regi)' },
  { id: '374398389855548', nombre: 'PAUTAS25' },
];

/** Fechas del periodo (hora de CDMX), para las columnas "Inicio/Fin del informe". */
export function fechasPeriodo(p: Periodo, hoy = new Date(Date.now() - 6 * 3600000)): { inicio: string; fin: string } {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const menos = (d: number) => new Date(hoy.getTime() - d * 86400000);
  const r = leerRango(p);
  if (r) return r;
  if (p === 'this_monthT') return { inicio: `${iso(hoy).slice(0, 8)}01`, fin: iso(hoy) };
  const dias = Number(p.match(/\d+/)?.[0] ?? 30);
  // Incluyen hoy (Windsor *_dT): N días contando el día en curso (verificado: last_7dT = 1–7 dic).
  return { inicio: iso(menos(dias - 1)), fin: iso(hoy) };
}
