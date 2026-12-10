/**
 * TIPOS DE LA PLATAFORMA
 * Estos tipos son también el esquema de la base de datos que tendrá el backend
 * (ver docs/BACKEND.md). Si cambias algo aquí, cámbialo también allá.
 */

export type ID = string;

/** Cuenta publicitaria de Meta. */
export interface CuentaPublicitaria {
  id: ID; // ID de Meta sin "act_"
  nombre: string;
  moneda: string; // MXN
  /** Límite de gasto diario. origen "meta" = leído de la API; "manual" = capturado. */
  limiteDiario: number | null;
  origenLimite: 'meta' | 'manual';
  /** Presupuesto diario ya comprometido (diarios activos + totales repartidos en los días que faltan). Lo calcula el backend. */
  comprometidoDiario: number;
  /** De dónde sale lo comprometido: capturado, calculado con Windsor o leído de Meta. */
  comprometidoOrigen?: 'manual' | 'windsor' | 'meta';
  /** Gasto de hoy (lo llena el backend). */
  gastoHoy: number;
  estado: 'activa' | 'restringida' | 'deshabilitada';
  notas?: string;
  /** Última vez que Windsor trajo anuncios de esta cuenta (null = nunca). */
  windsorVisto?: string | null;
  /** Resultado de la última lectura con el token de Meta (null = no revisada). */
  metaOk?: boolean | null;
  metaError?: string | null;
  /** Oculta en la plataforma (no se borra su historial). */
  oculta?: boolean;
}

export type TipoRegla = 'prefijo' | 'contiene' | 'pagina' | 'campana';

/** Regla para reconocer automáticamente los anuncios de un cliente. */
export interface ReglaAsignacion {
  id: ID;
  tipo: TipoRegla;
  valor: string;
}

export interface UsuarioCliente {
  id: ID;
  nombre: string;
  correo: string;
  activo: boolean;
  /** Solo de ida: contraseña nueva a guardar (el servidor la cifra y nunca la devuelve). */
  contrasena?: string;
  /** Lo informa el servidor: si ya tiene contraseña. */
  tieneContrasena?: boolean;
}

export interface Cliente {
  id: ID;
  nombre: string;
  contacto: string;
  telefono: string;
  color: string; // color de marca para su reporte
  activo: boolean;
  /** Cuentas donde pueden vivir sus anuncios (las reglas solo buscan ahí). Vacío = todas. */
  cuentas: ID[];
  reglas: ReglaAsignacion[];
  usuarios: UsuarioCliente[];
  plantillaReporte: ID;
  notas?: string;
}

/** Anuncio (nivel anuncio) con sus métricas del periodo. */
export interface Anuncio {
  id: ID;
  nombre: string;
  campana: string;
  conjunto: string;
  cuentaId: ID;
  pagina: string; // nombre de la página (o su ID si aún no tiene nombre)
  paginaId?: string;
  objetivo: string;
  estado: 'activo' | 'pausado' | 'terminado';
  enlace?: string; // el principal: Instagram si el anuncio usa una publicación de Instagram, si no Facebook
  enlaceFacebook?: string;
  enlaceInstagram?: string;
  inversion: number;
  impresiones: number;
  alcance: number;
  frecuencia: number;
  clics: number;
  resultados: number;
  tipoResultado: string;
  reproducciones3s: number;
  thruplays: number;
  interacciones: number;
  leads?: number;
  mensajes?: number;
  llamadas?: number;
  calidad?: { calidad: string; interaccion: string; conversion: string };
}

/** Desglose por edad y sexo de un anuncio. */
export interface FilaDesglose {
  edad: string;
  sexo: 'Hombre' | 'Mujer' | 'Sin dato';
  gasto: number;
  resultados: number;
  impresiones: number;
  alcance: number;
  frecuencia?: number;
  espectadores?: number;
  tiempoPromedio?: number;
  p25?: number;
  p50?: number;
  p75?: number;
  p95?: number;
  p100?: number;
  thruplays?: number;
  reproducciones?: number;
}

/** Datos del anuncio que pide el formato de Ads Manager (columnas fijas del reporte). */
export interface FichaAnuncio {
  campanaId: string;
  conjuntoId: string;
  conjunto: string;
  paginaId: string;
  objetivoCodigo: string;
  estadoEntrega: string;
  entregaCampana: string;
  atribucion: string;
  presupuestoCampana: number | null;
  tipoPresupuestoCampana: string;
  presupuestoConjunto: string;
  tipoPresupuestoConjunto: string;
  tipoCompra: string;
  calidad: string;
  interaccion: string;
  conversion: string;
  cuentaNombre: string;
  cuentaId: string;
  moneda: string;
}

export interface VideoRetencion {
  p25: number;
  p50: number;
  p75: number;
  p95: number;
  p100: number;
  reproducciones: number;
  tiempoPromedio: number;
}

export interface FilaRegion { region: string; gasto: number; impresiones: number; alcance: number; resultados: number | null }
export interface FilaUbicacion { plataforma: string; posicion: string; gasto: number; impresiones: number; alcance: number; resultados: number }
export interface Segmentacion {
  edadMin: number | null;
  edadMax: number | null;
  generos: string;
  lugares: string[];
  audiencias: string[];
  excluidas: string[];
  intereses: string[];
  plataformas: string[];
  posiciones: string[];
  advantage: boolean | null;
}

export interface DetalleAnuncio {
  pagina: string;
  enlace: string;
  tipoResultado: string;
  inicio: string;
  fin: string;
  presupuesto: number;
  video: VideoRetencion;
  desglose: FilaDesglose[];
  ficha?: FichaAnuncio;
  regiones?: FilaRegion[];
  ubicaciones?: FilaUbicacion[];
  formato?: string;
  segmentacion?: Segmentacion | null;
  cobro?: string;
  puja?: string;
  inicioConjunto?: string;
  finConjunto?: string;
  /** Alcance deduplicado de toda su campaña y cuántos anuncios con gasto tiene esa campaña (para el total del reporte). */
  alcanceCampana?: number;
  anunciosCampana?: number;
}

/** Asignación fija de un anuncio a un cliente (manda sobre las reglas y sobrevive a cambios de nombre). */
export interface AsignacionManual {
  anuncioId: ID;
  clienteId: ID | null; // null = "ignorar / no es de ningún cliente"
  fecha: string;
}

export type SeccionReporte = 'resumen' | 'anuncios' | 'edadSexo' | 'video' | 'calidad' | 'enlaces';

export interface PlantillaReporte {
  id: ID;
  nombre: string;
  metricaPrincipal: 'thruplays' | 'resultados' | 'alcance' | 'clics' | 'interacciones';
  secciones: SeccionReporte[];
}

export interface Configuracion {
  agencia: string;
  colorMarca: string;
  convencionNombres: string;
  /** Lo informa el servidor según sus variables de entorno. */
  windsorConectado: boolean;
  metaConectado: boolean;
  sincronizacionHora: string; // informativo: el cron real está en vercel.json
  /** Permite que quien crea una pauta también la apruebe y la active (para equipos de una sola persona). */
  aprobarPropias?: boolean;
}

export interface Pagina {
  id: ID;
  nombre: string;
}

export type Periodo = 'last_7d' | 'last_14d' | 'last_30d' | 'last_90d' | 'this_monthT';

export interface EstadoSync {
  periodo: Periodo;
  at: string | null;
  ok: boolean;
  mensaje: string;
  filas: number;
}

/** Grupo de anuncios elegidos a mano para darles seguimiento y reportarlos juntos. */
export interface Monitoreo {
  id: ID;
  nombre: string;
  clienteId: ID | null;
  anuncios: ID[];
  notas?: string;
  creado?: string;
}

export interface BaseDatos {
  cuentas: CuentaPublicitaria[];
  clientes: Cliente[];
  anuncios: Anuncio[];
  asignaciones: AsignacionManual[];
  plantillas: PlantillaReporte[];
  config: Configuracion;
  paginas: Pagina[];
  monitoreos: Monitoreo[];
}
