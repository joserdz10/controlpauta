/**
 * DATOS DE EJEMPLO
 * Anuncios: resultados reales de tus cuentas (últimos 30 días al 26-nov-2026, vía Windsor).
 * Desglose por edad/sexo y video: tu CSV "Campañas de Economía" (30-oct a 11-nov).
 * Topes diarios, presupuestos comprometidos, clientes y usuarios: INVENTADOS para la demo.
 * Cuando exista el backend, este archivo se deja de usar.
 */
import type { Anuncio, BaseDatos, CuentaPublicitaria, DetalleAnuncio } from '../tipos';
import desglose from './desglose.json';

export const DETALLES = desglose as Record<string, DetalleAnuncio>;

const P25 = '374398389855548';
const TAM = '508633923464174';
const HN = '176930541782442';

// [id, nombre, cuenta, objetivo, gasto, impresiones, alcance, frecuencia, clics, reprod3s, thruplays, interacciones]
type Fila = [string, string, string, string, number, number, number, number, number, number, number, number];
const FILAS: Fila[] = [
  ['120256245697850210', 'LAREVOLUCIÓN_THRU_VIDEO_01', P25, 'OUTCOME_ENGAGEMENT', 4999.6, 299672, 262985, 1.14, 5804, 204670, 79540, 206654],
  ['120256245730700210', 'LAREVOLUCIÓN_THRU_VIDEO_02', P25, 'OUTCOME_ENGAGEMENT', 5000, 215421, 171495, 1.26, 5304, 125619, 63349, 128605],
  ['120256245733980210', 'MXALDÍA_THRU_VIDEO_01', P25, 'OUTCOME_ENGAGEMENT', 4997.98, 167998, 131719, 1.28, 7243, 107769, 48446, 110750],
  ['120256245748150210', 'MXALDÍA_THRU_VIDEO_02', P25, 'OUTCOME_ENGAGEMENT', 4990.73, 175249, 120296, 1.46, 5018, 105278, 46029, 107884],
  ['120256353933340210', 'LAREVOLUCIÓN_VIEWS_ALH', P25, 'OUTCOME_AWARENESS', 3916.95, 266109, 169646, 1.57, 2148, 38477, 7791, 38739],
  ['120256354202950210', 'MXALDÍA_VIEWS_ALH', P25, 'OUTCOME_AWARENESS', 3890.7, 267273, 168328, 1.59, 4602, 56437, 14144, 56810],
  ['120256374325810210', 'ELMETEORO_ALCANCE_TLAUQUEPAQUE', P25, 'OUTCOME_AWARENESS', 2606.46, 270348, 182264, 1.48, 1406, 0, 0, 459],
  ['120252678808520391', 'ALCANCE_CMC1_PUNTOCERO', TAM, 'OUTCOME_AWARENESS', 66.34, 9018, 8694, 1.04, 37, 1522, 155, 1525],
  ['120252678946890391', 'ALCANCE_CMC2_NUEVA_RUTA', TAM, 'OUTCOME_AWARENESS', 67.25, 9483, 9166, 1.03, 73, 2009, 231, 2013],
  ['120252734195670391', 'ALCANCE_CMC3_PUNTOCERO', TAM, 'OUTCOME_AWARENESS', 278.59, 41660, 38612, 1.08, 194, 5259, 374, 5281],
  ['120252734242570391', 'NuevaRuta_Alcance_HortenciaFigueroa6', TAM, 'OUTCOME_AWARENESS', 65.39, 7544, 7395, 1.02, 142, 1577, 371, 1588],
  ['120252734280550391', 'ElMeteoro_Alcance_HortenciaFigueroa7', TAM, 'OUTCOME_AWARENESS', 60.7, 7504, 7179, 1.05, 226, 1835, 335, 1850],
  ['120252734525920391', 'ALCANCE_CMC4_LAREVOLUCION', TAM, 'OUTCOME_AWARENESS', 280.03, 42668, 41181, 1.04, 226, 5660, 406, 5679],
  ['120252820047810391', 'ALCANCE_CMC5_LANUEVARUTA', TAM, 'OUTCOME_AWARENESS', 500, 78670, 59994, 1.31, 138, 0, 0, 77],
  ['120252820076000391', 'ALCANCE_CMC6_LANUEVA RUTA', TAM, 'OUTCOME_AWARENESS', 500, 78920, 60449, 1.31, 145, 0, 0, 89],
  ['120252891215160391', 'LLAMADAS 1_ELMETEOROALCANCE', TAM, 'OUTCOME_AWARENESS', 5000, 748417, 443619, 1.69, 1226, 0, 0, 597],
  ['120252891234860391', 'LLAMADAS 2_ELMETEOROALCANCE', TAM, 'OUTCOME_AWARENESS', 5000, 681809, 420064, 1.62, 2061, 52161, 5646, 52442],
  ['120252891263340391', 'ALCANCE_CMC7_LANUEVA RUTA', TAM, 'OUTCOME_AWARENESS', 500, 93822, 69627, 1.35, 145, 0, 0, 74],
  ['120252894124290391', 'LLAMADAS 3_Zacatecas al día', TAM, 'OUTCOME_AWARENESS', 5000, 728830, 433556, 1.68, 1385, 0, 0, 687],
  ['120252894138810391', 'LLAMADAS 4_Zacatecas al día', TAM, 'OUTCOME_AWARENESS', 4999.99, 678702, 407449, 1.67, 2039, 47451, 5388, 47722],
  ['120252894145450391', 'LLAMADAS 5_HorizonteZacatecano', TAM, 'OUTCOME_AWARENESS', 5000, 723948, 425332, 1.7, 1144, 0, 0, 538],
  ['120252894161340391', 'LLAMADAS 6_HorizonteZacatecano', TAM, 'OUTCOME_AWARENESS', 5000, 694837, 432432, 1.61, 2028, 46173, 5196, 46394],
  ['120252894170280391', 'LLAMADAS 7_ZacatecasEnFoco', TAM, 'OUTCOME_AWARENESS', 5000, 725291, 428725, 1.69, 1286, 0, 0, 644],
  ['120252894180060391', 'LLAMADAS 8_ZacatecasEnFoco', TAM, 'OUTCOME_AWARENESS', 5000, 676126, 410586, 1.65, 2179, 49809, 5581, 50084],
  ['120252894189560391', 'LLAMADAS 9_PulsoAltiplano', TAM, 'OUTCOME_AWARENESS', 5000, 742891, 442464, 1.68, 1395, 0, 0, 674],
  ['120252894206430391', 'LLAMADAS 10_PulsoAltiplano', TAM, 'OUTCOME_AWARENESS', 5000, 669303, 406050, 1.65, 2116, 49528, 5588, 49798],
  ['120256585990640670', 'KH_CY_NOTICIERO_INV_29-OCT-3-NOV_PRENSAGOB', HN, 'OUTCOME_ENGAGEMENT', 2000, 108357, 83654, 1.3, 1678, 52792, 22258, 53257],
  ['120256587279530670', 'KH_INFLUENCER_INVERSIÓN_29-OCT-03-NOV_ZONAVIRAL', HN, 'OUTCOME_ENGAGEMENT', 1999.81, 105936, 76302, 1.39, 2435, 56439, 20961, 56930],
  ['120256607393660670', 'KH_CY_OBRAS_VAGUADA_30-OCT-4-NOV-VibraHidalgo', HN, 'OUTCOME_ENGAGEMENT', 2000, 149594, 112265, 1.33, 2239, 79494, 27835, 80028],
  ['120256619653580670', 'KH_CT_CLIP_HGO_PUNTA_DESARROLLO_30-OCT-8-NOV_PRENSAGOBERNACION', HN, 'OUTCOME_ENGAGEMENT', 2499.57, 181380, 117020, 1.55, 9032, 80419, 32280, 81191],
  ['120256619680670670', 'KH_CY_CS-POLO-DE-DESAR_30-OCT-8-NOV_RaicesHidalgo', HN, 'OUTCOME_ENGAGEMENT', 2500, 181625, 101900, 1.78, 4321, 77673, 35507, 78498],
  ['120256619920540670', 'KH_CY_CLIP_CS-CRECIM_ANUAL_30-OCT-8-NOV_RaicesHidalgo', HN, 'OUTCOME_ENGAGEMENT', 2499.74, 177996, 122064, 1.46, 8211, 72285, 31104, 73835],
  ['120256620037790670', 'KH_CY_4-VECES-MAS-QUE-EU_30-OCT-8-NOV_PrensaGobernacion', HN, 'OUTCOME_ENGAGEMENT', 2499.68, 137908, 104039, 1.33, 4753, 62687, 26580, 63268],
  ['120256696308440670', 'KH_CY_CLIP-1_MAÑANERA-ECONO_4-NOV-30-NOV_PRENSAGOBERNACION', HN, 'OUTCOME_ENGAGEMENT', 4999.56, 106669, 77612, 1.37, 760, 67220, 44535, 67553],
  ['120256696437210670', 'KH_CY_CLIP-2_MAÑANERA-ECONO_4-NOV-30-NOV_RAICESHIDALGO', HN, 'OUTCOME_ENGAGEMENT', 5000, 241720, 163735, 1.48, 3278, 115333, 41667, 116588],
  ['120256696467260670', 'KH_CY_CLIP-2_MAÑANERA-ECONO_4-NOV-30-NOV_CONEXIONVIOLETANuevo anuncio de Interacción', HN, 'OUTCOME_ENGAGEMENT', 4999.91, 99381, 74175, 1.34, 811, 63738, 45700, 64158],
  ['120256925039570670', 'KH_SERIEHERNANDEZ_CAPITULO_01_ZONAVIRALH', HN, 'OUTCOME_ENGAGEMENT', 19931.52, 613546, 315556, 1.94, 738, 174247, 48259, 176334],
  ['120256925119280670', 'KH_SERIEHERNANDEZ_CAPITULO_02_ZONAVIRALH', HN, 'OUTCOME_ENGAGEMENT', 19885.36, 442698, 299881, 1.48, 1076, 146528, 53363, 148788],
  ['120257032731290670', 'KH_SERIEHERNANDEZ_CAPITULO_03_ZONAVIRALH', HN, 'OUTCOME_ENGAGEMENT', 752.86, 23318, 21419, 1.09, 41, 7429, 2243, 7546],
  ['120257032785920670', 'KH_SERIEHERNANDEZ_CAPITULO_04_ZONAVIRALH', HN, 'OUTCOME_ENGAGEMENT', 697.61, 21330, 19986, 1.07, 31, 8045, 2248, 8142],
];

const OBJ: Record<string, string> = { OUTCOME_ENGAGEMENT: 'Interacción', OUTCOME_AWARENESS: 'Reconocimiento' };

export const ANUNCIOS: Anuncio[] = FILAS.map(([id, nombre, cuentaId, objetivo, inversion, impresiones, alcance, frecuencia, clics, v3, thru, eng]) => {
  const det = DETALLES[id];
  const campana = nombre.replace('Nuevo anuncio de Interacción', '');
  const esVideo = thru > 0;
  return {
    id, nombre, campana, conjunto: campana, cuentaId,
    pagina: det?.pagina ?? '—',
    objetivo: OBJ[objetivo] ?? objetivo,
    estado: /SERIEHERNANDEZ_CAPITULO_0[34]/.test(nombre) ? 'activo' : 'terminado',
    enlace: det?.enlace,
    inversion, impresiones, alcance, frecuencia, clics,
    resultados: esVideo ? thru : alcance,
    tipoResultado: esVideo ? 'ThruPlay' : 'Alcance',
    reproducciones3s: v3, thruplays: thru, interacciones: eng,
  };
});

const CUENTAS: CuentaPublicitaria[] = [
  { id: '2044815135900487', nombre: 'NL2024', moneda: 'MXN', limiteDiario: 15000, origenLimite: 'manual', comprometidoDiario: 0, gastoHoy: 0, estado: 'activa' },
  { id: '508633923464174', nombre: 'Tam3', moneda: 'MXN', limiteDiario: 25000, origenLimite: 'manual', comprometidoDiario: 3200, gastoHoy: 1850, estado: 'activa' },
  { id: '964092628409213', nombre: '2024Campañas', moneda: 'MXN', limiteDiario: 8000, origenLimite: 'manual', comprometidoDiario: 0, gastoHoy: 0, estado: 'activa' },
  { id: '176930541782442', nombre: 'HN', moneda: 'MXN', limiteDiario: 30000, origenLimite: 'manual', comprometidoDiario: 24500, gastoHoy: 17320, estado: 'activa' },
  { id: '826043057927171', nombre: 'N70 Tamaulipas 2 Vieja (Regi)', moneda: 'MXN', limiteDiario: null, origenLimite: 'manual', comprometidoDiario: 0, gastoHoy: 0, estado: 'restringida', notas: 'Revisar estado en Calidad de la cuenta' },
  { id: '374398389855548', nombre: 'PAUTAS25', moneda: 'MXN', limiteDiario: 20000, origenLimite: 'manual', comprometidoDiario: 6400, gastoHoy: 4100, estado: 'activa' },
];

export const BASE_INICIAL: BaseDatos = {
  cuentas: CUENTAS,
  anuncios: ANUNCIOS,
  clientes: [
    {
      id: 'c-hidalgo', nombre: 'Gobierno de Hidalgo (KH)', contacto: 'Contacto de ejemplo', telefono: '', color: '#7b2d43', activo: true,
      cuentas: [HN],
      reglas: [{ id: 'r1', tipo: 'prefijo', valor: 'KH_' }],
      usuarios: [{ id: 'u1', nombre: 'Usuario demo Hidalgo', correo: 'hidalgo@ejemplo.com', activo: true }],
      plantillaReporte: 'p-video',
    },
    {
      id: 'c-zacatecas', nombre: 'Zacatecas (Llamadas)', contacto: 'Contacto de ejemplo', telefono: '', color: '#1f6f8b', activo: true,
      cuentas: [TAM],
      reglas: [{ id: 'r2', tipo: 'prefijo', valor: 'LLAMADAS' }],
      usuarios: [{ id: 'u2', nombre: 'Usuario demo Zacatecas', correo: 'zacatecas@ejemplo.com', activo: true }],
      plantillaReporte: 'p-alcance',
    },
  ],
  asignaciones: [],
  plantillas: [
    { id: 'p-video', nombre: 'Video / ThruPlay (formato Economía)', metricaPrincipal: 'thruplays', secciones: ['resumen', 'anuncios', 'edadSexo', 'video', 'enlaces'] },
    { id: 'p-alcance', nombre: 'Alcance', metricaPrincipal: 'alcance', secciones: ['resumen', 'anuncios', 'edadSexo'] },
  ],
  config: {
    agencia: 'Pautas',
    colorMarca: '#3d5afe',
    convencionNombres: 'CLIENTE_OBJETIVO_TEMA_FECHAS_PAGINA',
    windsorConectado: true,
    metaConectado: false,
    sincronizacionHora: '03:00',
  },
};
