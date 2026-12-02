import type { Configuracion, CuentaPublicitaria, Periodo, PlantillaReporte } from './tipos';

export const PERIODOS: Record<Periodo, string> = {
  last_7d: 'Últimos 7 días',
  last_14d: 'Últimos 14 días',
  last_30d: 'Últimos 30 días',
  last_90d: 'Últimos 90 días',
  this_monthT: 'Este mes',
};
export const FRASE_PERIODO: Record<Periodo, string> = {
  last_7d: 'los últimos 7 días', last_14d: 'los últimos 14 días', last_30d: 'los últimos 30 días', last_90d: 'los últimos 90 días', this_monthT: 'lo que va del mes',
};
export const esPeriodo = (p: unknown): p is Periodo => typeof p === 'string' && p in PERIODOS;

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
