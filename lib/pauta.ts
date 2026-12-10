/**
 * PAUTA NUEVA: tipos, reglas y traducción a la API de Meta.
 * Archivo puro (sin servidor ni pantallas): lo usan el editor, la revisión y la publicación,
 * para que lo que se aprueba sea exactamente lo que se manda a Meta.
 */

export type ObjetivoPauta = 'alcance' | 'thruplay' | 'interaccion' | 'trafico';
export type TipoCreativo = 'imagen' | 'video' | 'publicacion';

export interface Lugar { key: string; nombre: string; tipo: 'country' | 'region' | 'city' }
export interface Interes { id: string; nombre: string }

export interface PautaSpec {
  nombre: string;
  clienteId: string;
  cuentaId: string;
  paginaId: string;
  paginaNombre?: string;
  instagramId?: string;
  objetivo: ObjetivoPauta;
  presupuestoTipo: 'diario' | 'total';
  presupuesto: number; // en la moneda de la cuenta (MXN)
  inicio: string; // 'YYYY-MM-DDTHH:mm', hora de CDMX
  fin: string;
  /** Anuncio sobre temas sociales, elecciones o política. */
  politico: boolean;
  pais: string; // ISO de 2 letras, para special_ad_category_country
  pagadoPor: string; // texto del descargo aprobado en Meta (para revisarlo; Meta pone el que está vinculado)
  mediosDigitales: boolean; // imagen/video creado o alterado digitalmente (IA)
  segmentacion: {
    edadMin: number;
    edadMax: number;
    generos: 'todos' | 'hombres' | 'mujeres';
    lugares: Lugar[];
    intereses: Interes[];
    plataformas: ('facebook' | 'instagram')[]; // vacío = automáticas
  };
  creativo: {
    tipo: TipoCreativo;
    texto: string;
    titulo: string;
    descripcion: string;
    enlace: string;
    boton: string;
    archivoId?: string; // imagen subida a la plataforma
    videoUrl?: string; // URL pública del video
    publicacionId?: string; // PAGEID_POSTID
  };
  notas: string;
}

export type EstadoPauta = 'borrador' | 'en_revision' | 'cambios' | 'aprobada' | 'publicando' | 'en_pausa' | 'activa' | 'error' | 'cancelada';

export const ESTADOS: Record<EstadoPauta, { texto: string; clase: string; ayuda: string }> = {
  borrador: { texto: 'Borrador', clase: '', ayuda: 'Se puede editar. Envíala a revisión cuando esté lista.' },
  en_revision: { texto: 'En revisión', clase: 'warn', ayuda: 'Esperando que otra persona la apruebe o pida cambios.' },
  cambios: { texto: 'Pidieron cambios', clase: 'bad', ayuda: 'Corrige lo que pidieron y vuelve a enviarla.' },
  aprobada: { texto: 'Aprobada', clase: 'ok', ayuda: 'Lista para crearse en Meta (en pausa, sin gastar).' },
  publicando: { texto: 'Creando en Meta…', clase: 'warn', ayuda: 'Se están creando campaña, conjunto y anuncio.' },
  en_pausa: { texto: 'En Meta, en pausa', clase: 'brand', ayuda: 'Ya existe en Meta pero la campaña está en pausa: no gasta. Revisa la vista previa y actívala.' },
  activa: { texto: 'Activa', clase: 'ok', ayuda: 'La campaña está encendida en Meta.' },
  error: { texto: 'Error al crear', clase: 'bad', ayuda: 'Algo falló en Meta. Corrige y reintenta: lo ya creado se reutiliza.' },
  cancelada: { texto: 'Cancelada', clase: '', ayuda: 'No se publicará.' },
};

/** Estados en los que todavía se puede editar (editar algo ya enviado o aprobado lo regresa a borrador). */
export const EDITABLES: EstadoPauta[] = ['borrador', 'cambios', 'en_revision', 'aprobada'];

export const OBJETIVOS: Record<ObjetivoPauta, {
  texto: string; ayuda: string; objetivoMeta: string; meta: string; optimizacion: string; destino?: string; etiquetaPlanificador: string; resultado: string;
}> = {
  alcance: { texto: 'Alcance', ayuda: 'Llegar a la mayor cantidad de personas.', objetivoMeta: 'OUTCOME_AWARENESS', meta: 'Reconocimiento', optimizacion: 'REACH', etiquetaPlanificador: 'Reconocimiento', resultado: 'Alcance' },
  thruplay: { texto: 'Reproducciones de video (ThruPlay)', ayuda: 'Que vean el video completo o 15 s.', objetivoMeta: 'OUTCOME_ENGAGEMENT', meta: 'Interacción', optimizacion: 'THRUPLAY', destino: 'ON_VIDEO', etiquetaPlanificador: 'Interacción', resultado: 'ThruPlay' },
  interaccion: { texto: 'Interacción con la publicación', ayuda: 'Reacciones, comentarios y compartidos.', objetivoMeta: 'OUTCOME_ENGAGEMENT', meta: 'Interacción', optimizacion: 'POST_ENGAGEMENT', destino: 'ON_POST', etiquetaPlanificador: 'Interacción', resultado: 'Interacción' },
  trafico: { texto: 'Tráfico al sitio web', ayuda: 'Clics hacia un enlace.', objetivoMeta: 'OUTCOME_TRAFFIC', meta: 'Tráfico', optimizacion: 'LINK_CLICKS', destino: 'WEBSITE', etiquetaPlanificador: 'Tráfico', resultado: 'Clics' },
};

export const BOTONES: Record<string, string> = {
  LEARN_MORE: 'Más información', WATCH_MORE: 'Ver más', SIGN_UP: 'Registrarte', CONTACT_US: 'Contáctanos', SEE_MORE: 'Ver más', NO_BUTTON: 'Sin botón',
};

/** Zona horaria con la que se capturan las fechas (CDMX no tiene horario de verano desde 2022). */
export const DESFASE = '-06:00';

export function specVacia(clienteId = '', cuentaId = ''): PautaSpec {
  const mañana = new Date(Date.now() - 6 * 3600000 + 86400000).toISOString().slice(0, 10);
  const enSiete = new Date(Date.now() - 6 * 3600000 + 7 * 86400000).toISOString().slice(0, 10);
  return {
    nombre: '', clienteId, cuentaId, paginaId: '', objetivo: 'thruplay', presupuestoTipo: 'total', presupuesto: 5000,
    inicio: `${mañana}T08:00`, fin: `${enSiete}T23:59`, politico: true, pais: 'MX', pagadoPor: '', mediosDigitales: false,
    segmentacion: { edadMin: 18, edadMax: 65, generos: 'todos', lugares: [{ key: 'MX', nombre: 'México', tipo: 'country' }], intereses: [], plataformas: [] },
    creativo: { tipo: 'video', texto: '', titulo: '', descripcion: '', enlace: '', boton: 'NO_BUTTON' },
    notas: '',
  };
}

/* ---------- Cálculos ---------- */

const ms = (f: string) => Date.parse(`${f}:00${DESFASE}`);

export function diasPauta(s: Pick<PautaSpec, 'inicio' | 'fin'>): number {
  const d = (ms(s.fin) - ms(s.inicio)) / 86400000;
  return Number.isFinite(d) && d > 0 ? Math.max(1, Math.ceil(d - 1e-9)) : 1;
}
export function diarioPauta(s: PautaSpec): number {
  return s.presupuestoTipo === 'diario' ? s.presupuesto : s.presupuesto / diasPauta(s);
}
export function totalPauta(s: PautaSpec): number {
  return s.presupuestoTipo === 'total' ? s.presupuesto : s.presupuesto * diasPauta(s);
}

/* ---------- Validación ---------- */

const URL_OK = /^https:\/\/[^\s]+\.[^\s]+$/i;

/** Problemas que impiden enviar a revisión, aprobar o publicar. Vacío = todo bien. */
export function validarSpec(s: PautaSpec, ahora = Date.now()): string[] {
  const e: string[] = [];
  if (!s.nombre.trim()) e.push('Ponle nombre a la pauta.');
  if (s.nombre.length > 200) e.push('El nombre es demasiado largo (máx. 200).');
  if (!s.clienteId) e.push('Elige el cliente.');
  if (!/^\d{5,25}$/.test(s.cuentaId)) e.push('Elige la cuenta publicitaria.');
  if (!/^\d{5,25}$/.test(s.paginaId) && s.creativo.tipo !== 'publicacion') e.push('Elige la página de Facebook.');
  if (!(s.presupuesto > 0)) e.push('El presupuesto debe ser mayor a cero.');
  const ini = ms(s.inicio), fin = ms(s.fin);
  if (!Number.isFinite(ini) || !Number.isFinite(fin)) e.push('Revisa las fechas de inicio y fin.');
  else {
    if (fin <= ini) e.push('La fecha de fin debe ser después del inicio.');
    if (fin < ahora + 3600000) e.push('La fecha de fin ya pasó o está a menos de una hora.');
    if (fin - ini > 180 * 86400000) e.push('La pauta no puede durar más de 180 días desde la plataforma.');
  }
  if (s.presupuestoTipo === 'diario' && Number.isFinite(ini) && Number.isFinite(fin) && fin - ini < 86400000) e.push('Con presupuesto diario, la pauta debe durar al menos 24 horas.');

  if (s.politico) {
    if (!s.pagadoPor.trim()) e.push('Anuncio político: escribe el "Pagado por" tal como está aprobado en Meta.');
    if (!/^[A-Z]{2}$/.test(s.pais)) e.push('Anuncio político: indica el país autorizado (ej. MX).');
  }

  const g = s.segmentacion;
  if (!(g.edadMin >= 13 && g.edadMin <= 65) || !(g.edadMax >= 13 && g.edadMax <= 65) || g.edadMin > g.edadMax) e.push('Rango de edad inválido (13 a 65+).');
  if (s.politico && g.edadMin < 18) e.push('Los anuncios políticos deben dirigirse a mayores de 18 años.');
  if (!g.lugares.length) e.push('Agrega al menos una ubicación.');

  const c = s.creativo;
  if (c.tipo !== 'publicacion' && !c.texto.trim()) e.push('Escribe el texto del anuncio.');
  if (c.texto.length > 2200) e.push('El texto es demasiado largo (máx. 2,200).');
  if (c.tipo === 'imagen' && !c.archivoId) e.push('Sube la imagen del anuncio.');
  if (c.tipo === 'video' && !URL_OK.test(c.videoUrl ?? '')) e.push('Pega la URL pública (https) del video.');
  if (c.tipo === 'publicacion' && !/^\d+_\d+$/.test(c.publicacionId ?? '')) e.push('El ID de la publicación debe verse así: IDPAGINA_IDPUBLICACION.');
  if (c.enlace && !URL_OK.test(c.enlace)) e.push('El enlace debe empezar con https://');
  if (s.objetivo === 'trafico' && c.tipo !== 'publicacion' && !c.enlace) e.push('Para tráfico necesitas un enlace de destino.');
  if (s.objetivo === 'thruplay' && c.tipo === 'imagen') e.push('ThruPlay solo funciona con video: cambia el objetivo o el creativo.');
  if (c.boton !== 'NO_BUTTON' && !c.enlace && c.tipo !== 'publicacion') e.push('Un botón necesita un enlace de destino.');
  return e;
}

/** Normaliza y recorta lo que llega del navegador (nunca se confía en él). */
export function limpiarSpec(x: unknown): PautaSpec {
  const v = (x ?? {}) as Partial<PautaSpec>;
  const base = specVacia();
  const t = (s: unknown, max: number) => String(s ?? '').slice(0, max);
  const num = (n: unknown, d: number) => (Number.isFinite(Number(n)) ? Number(n) : d);
  const g = (v.segmentacion ?? base.segmentacion) as PautaSpec['segmentacion'];
  const c = (v.creativo ?? base.creativo) as PautaSpec['creativo'];
  return {
    nombre: t(v.nombre, 200).trim(), clienteId: t(v.clienteId, 64), cuentaId: t(v.cuentaId, 25).replace(/^act_/, ''),
    paginaId: t(v.paginaId, 25), paginaNombre: t(v.paginaNombre, 120), instagramId: /^\d{5,25}$/.test(String(v.instagramId ?? '')) ? String(v.instagramId) : undefined,
    objetivo: (v.objetivo && v.objetivo in OBJETIVOS ? v.objetivo : base.objetivo) as ObjetivoPauta,
    presupuestoTipo: v.presupuestoTipo === 'diario' ? 'diario' : 'total',
    presupuesto: Math.round(Math.max(0, num(v.presupuesto, 0)) * 100) / 100,
    inicio: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v.inicio)) ? String(v.inicio) : base.inicio,
    fin: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v.fin)) ? String(v.fin) : base.fin,
    politico: !!v.politico, pais: t(v.pais || 'MX', 2).toUpperCase(), pagadoPor: t(v.pagadoPor, 120).trim(), mediosDigitales: !!v.mediosDigitales,
    segmentacion: {
      edadMin: Math.round(num(g.edadMin, 18)), edadMax: Math.round(num(g.edadMax, 65)),
      generos: g.generos === 'hombres' || g.generos === 'mujeres' ? g.generos : 'todos',
      lugares: (Array.isArray(g.lugares) ? g.lugares : []).slice(0, 200)
        .filter((l) => l && ['country', 'region', 'city'].includes(l.tipo) && /^[A-Za-z0-9:_-]{1,40}$/.test(String(l.key)))
        .map((l) => ({ key: String(l.key), nombre: t(l.nombre, 120), tipo: l.tipo })),
      intereses: (Array.isArray(g.intereses) ? g.intereses : []).slice(0, 50).filter((i) => /^\d{3,25}$/.test(String(i?.id))).map((i) => ({ id: String(i.id), nombre: t(i.nombre, 120) })),
      plataformas: (Array.isArray(g.plataformas) ? g.plataformas : []).filter((p) => p === 'facebook' || p === 'instagram'),
    },
    creativo: {
      tipo: c.tipo === 'imagen' || c.tipo === 'publicacion' ? c.tipo : 'video',
      texto: t(c.texto, 2200), titulo: t(c.titulo, 255), descripcion: t(c.descripcion, 255), enlace: t(c.enlace, 1000).trim(),
      boton: c.boton && c.boton in BOTONES ? c.boton : 'NO_BUTTON',
      archivoId: c.archivoId ? t(c.archivoId, 64) : undefined, videoUrl: c.videoUrl ? t(c.videoUrl, 1000).trim() : undefined,
      publicacionId: c.publicacionId ? t(c.publicacionId, 60).trim() : undefined,
    },
    notas: t(v.notas, 2000),
  };
}

/* ---------- Traducción a Meta ---------- */

const centavos = (x: number) => String(Math.round(x * 100));
const fechaMeta = (f: string) => `${f}:00${DESFASE}`;

/** Nombres con los que se crea en Meta (la convención de nombres de la agencia va en "nombre"). */
export function nombresMeta(s: PautaSpec) {
  return { campana: s.nombre, conjunto: `${s.nombre} · CJ`, anuncio: `${s.nombre} · AD` };
}

export function campanaMeta(s: PautaSpec) {
  return {
    name: nombresMeta(s).campana,
    objective: OBJETIVOS[s.objetivo].objetivoMeta,
    buying_type: 'AUCTION',
    special_ad_categories: s.politico ? ['ISSUES_ELECTIONS_POLITICS'] : [],
    ...(s.politico ? { special_ad_category_country: [s.pais] } : {}),
    // Presupuesto en el conjunto (desde v24 hay que decir explícitamente si se comparte).
    is_adset_budget_sharing_enabled: false,
    // La campaña nace en pausa: nada gasta hasta que alguien la active desde la plataforma.
    status: 'PAUSED',
  };
}

export function segmentacionMeta(s: PautaSpec) {
  const g = s.segmentacion;
  const geo: Record<string, unknown> = {};
  const paises = g.lugares.filter((l) => l.tipo === 'country').map((l) => l.key);
  const regiones = g.lugares.filter((l) => l.tipo === 'region').map((l) => ({ key: l.key }));
  const ciudades = g.lugares.filter((l) => l.tipo === 'city').map((l) => ({ key: l.key }));
  if (paises.length) geo.countries = paises;
  if (regiones.length) geo.regions = regiones;
  if (ciudades.length) geo.cities = ciudades;
  return {
    geo_locations: geo,
    age_min: g.edadMin,
    age_max: g.edadMax,
    ...(g.generos === 'hombres' ? { genders: [1] } : g.generos === 'mujeres' ? { genders: [2] } : {}),
    ...(g.intereses.length ? { flexible_spec: [{ interests: g.intereses.map((i) => ({ id: i.id, name: i.nombre })) }] } : {}),
    ...(g.plataformas.length ? { publisher_platforms: g.plataformas } : {}),
    // Respeta la segmentación tal cual (sin que Meta la amplíe por su cuenta).
    targeting_automation: { advantage_audience: 0 },
  };
}

export function conjuntoMeta(s: PautaSpec, campanaId: string) {
  const o = OBJETIVOS[s.objetivo];
  return {
    name: nombresMeta(s).conjunto,
    campaign_id: campanaId,
    ...(s.presupuestoTipo === 'diario' ? { daily_budget: centavos(s.presupuesto) } : { lifetime_budget: centavos(s.presupuesto) }),
    start_time: fechaMeta(s.inicio),
    end_time: fechaMeta(s.fin),
    optimization_goal: o.optimizacion,
    billing_event: 'IMPRESSIONS',
    bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
    ...(o.destino ? { destination_type: o.destino } : {}),
    targeting: segmentacionMeta(s),
    // Activo, pero no entrega mientras la campaña esté en pausa.
    status: 'ACTIVE',
  };
}

export function categoriaAutorizacion(s: PautaSpec): string | undefined {
  if (!s.politico) return undefined;
  return s.mediosDigitales ? 'POLITICAL_WITH_DIGITALLY_CREATED_MEDIA' : 'POLITICAL';
}

/** object_story_spec (o post existente) del creativo. imagen = hash ya subido; video = id y miniatura ya listos. */
export function creativoMeta(s: PautaSpec, recursos: { imagenHash?: string; videoId?: string; miniatura?: string }) {
  const c = s.creativo;
  const nombre = `${s.nombre} · creativo`;
  if (c.tipo === 'publicacion') return { name: nombre, object_story_id: c.publicacionId };
  const boton = c.boton !== 'NO_BUTTON' && c.enlace ? { call_to_action: { type: c.boton, value: { link: c.enlace } } } : {};
  const base: Record<string, unknown> = { page_id: s.paginaId, ...(s.instagramId ? { instagram_user_id: s.instagramId } : {}) };
  if (c.tipo === 'imagen') {
    base[c.enlace ? 'link_data' : 'photo_data'] = c.enlace
      ? { image_hash: recursos.imagenHash, link: c.enlace, message: c.texto, ...(c.titulo ? { name: c.titulo } : {}), ...(c.descripcion ? { description: c.descripcion } : {}), ...boton }
      : { image_hash: recursos.imagenHash, caption: c.texto };
  } else {
    base.video_data = {
      video_id: recursos.videoId, image_url: recursos.miniatura, message: c.texto,
      ...(c.titulo ? { title: c.titulo } : {}), ...(c.descripcion ? { link_description: c.descripcion } : {}), ...boton,
    };
  }
  return { name: nombre, object_story_spec: base };
}

export function anuncioMeta(s: PautaSpec, conjuntoId: string, creativoId: string) {
  const cat = categoriaAutorizacion(s);
  return {
    name: nombresMeta(s).anuncio,
    adset_id: conjuntoId,
    creative: { creative_id: creativoId },
    ...(cat ? { authorization_category: cat } : {}),
    status: 'ACTIVE',
  };
}

/* ---------- Revisión ---------- */

/** Puntos que quien aprueba debe confirmar. Los políticos agregan los de transparencia. */
export function checklist(s: PautaSpec): { id: string; texto: string }[] {
  const base = [
    { id: 'contenido', texto: 'Revisé el texto, el creativo y el enlace (ortografía, datos, que sea el archivo correcto).' },
    { id: 'presupuesto', texto: 'El presupuesto, las fechas y la cuenta son los acordados con el cliente.' },
    { id: 'segmentacion', texto: 'La segmentación (lugares, edades, intereses) es la correcta.' },
  ];
  if (!s.politico) return base;
  return [
    ...base,
    { id: 'autorizacion', texto: `La persona conectada a Meta está autorizada para anuncios políticos en ${s.pais} y la cuenta está vinculada a la página.` },
    { id: 'descargo', texto: `El descargo "Pagado por ${s.pagadoPor || '…'}" está aprobado en Meta y vinculado a esta cuenta publicitaria.` },
    { id: 'ley', texto: 'Cumple la normativa electoral aplicable (periodos de veda, contenido, responsable del gasto).' },
    { id: 'medios', texto: s.mediosDigitales ? 'Está marcado que usa imagen o video creado o alterado digitalmente.' : 'El creativo no usa imágenes ni videos realistas creados o alterados digitalmente (si los usa, márcalo).' },
  ];
}
