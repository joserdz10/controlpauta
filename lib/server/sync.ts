import 'server-only';
import { q, tx } from './db';
import type { Anuncio, DetalleAnuncio, FilaDesglose, Periodo } from '../tipos';
import { fechasPeriodo, hoyMx, leerRango } from '../defaults';

/* =========================================================================
 * WINDSOR → anuncios y desglose por edad/sexo, guardados por periodo.
 * ========================================================================= */

const CAMPOS_ANUNCIO = [
  'account_id', 'account_name', 'account_currency', 'campaign_id', 'campaign', 'adset_name', 'ad_id', 'ad_name', 'objective',
  'effective_status', 'effective_object_story_id', 'instagram_permalink_url',
  'spend', 'impressions', 'reach', 'frequency', 'clicks',
  'actions_video_view', 'video_thruplay_watched_actions_video_view', 'actions_post_engagement',
  'actions_lead', 'actions_onsite_conversion_messaging_conversation_started_7d', 'actions_click_to_call_native_call_placed',
  'quality_ranking', 'engagement_rate_ranking', 'conversion_rate_ranking',
  'video_play_actions_video_view', 'video_p25_watched_actions_video_view', 'video_p50_watched_actions_video_view',
  'video_p75_watched_actions_video_view', 'video_p95_watched_actions_video_view', 'video_p100_watched_actions_video_view',
  'video_avg_time_watched_actions_video_view',
  'adset_id', 'campaign_effective_status', 'campaign_daily_budget', 'campaign_lifetime_budget', 'adset_daily_budget', 'adset_lifetime_budget',
  'buying_type', 'ad_preview_shareable_link', 'adset_end_time', 'campaign_stop_time',
  'object_type', 'adset_targeting', 'adset_billing_event', 'adset_bid_strategy', 'adset_start_time',
];
const METRICAS_RESULTADO = ['video_thruplay_watched_actions_video_view', 'actions_lead', 'actions_onsite_conversion_messaging_conversation_started_7d'];
const CAMPOS_REGION = ['ad_id', 'region', 'spend', 'impressions', 'reach', ...METRICAS_RESULTADO];
const CAMPOS_UBICACION = ['ad_id', 'publisher_platform', 'platform_position', 'spend', 'impressions', 'reach', ...METRICAS_RESULTADO];

const POSICION: Record<string, string> = {
  feed: 'Feed', instagram_reels: 'Reels', facebook_reels: 'Reels', instagram_stories: 'Historias', facebook_stories: 'Historias',
  instagram_explore: 'Explorar', instagram_explore_grid_home: 'Explorar', instream_video: 'Video in-stream', marketplace: 'Marketplace',
  search: 'Búsqueda', facebook_reels_overlay: 'Anuncios en reels', instagram_profile_feed: 'Perfil', profile_feed: 'Perfil',
  an_classic: 'Audience Network', rewarded_video: 'Video con recompensa', right_hand_column: 'Columna derecha', video_feeds: 'Feeds de video',
};
const PLATAFORMA: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', audience_network: 'Audience Network', messenger: 'Messenger', threads: 'Threads' };

/** Resume la segmentación del conjunto (JSON de Meta) en algo legible. */
function resumirSegmentacion(crudo: unknown): import('../tipos').Segmentacion | null {
  if (typeof crudo !== 'string' || !crudo.trim().startsWith('{')) return null;
  try {
    const t = JSON.parse(crudo) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const nombres = (xs: unknown) => (Array.isArray(xs) ? xs.map((x) => (typeof x === 'string' ? x : x?.name)).filter(Boolean) as string[] : []);
    const geo = t.geo_locations ?? {};
    const lugares = [...nombres(geo.countries?.map((c: string) => ({ name: c === 'MX' ? 'México' : c }))), ...nombres(geo.regions), ...nombres(geo.cities), ...nombres(geo.zips), ...nombres(geo.custom_locations?.map((c: any) => ({ name: c.name ?? `${c.radius ?? ''} km alrededor de un punto` })))]; // eslint-disable-line @typescript-eslint/no-explicit-any
    const intereses: string[] = [];
    for (const f of [t, ...(Array.isArray(t.flexible_spec) ? t.flexible_spec : [])]) for (const k of ['interests', 'behaviors', 'work_positions', 'life_events', 'family_statuses', 'education_majors']) intereses.push(...nombres(f?.[k]));
    const g = Array.isArray(t.genders) ? t.genders : [];
    return {
      edadMin: t.age_min ?? null, edadMax: t.age_max ?? null,
      generos: g.length === 1 ? (g[0] === 1 ? 'Hombres' : 'Mujeres') : 'Todos',
      lugares, audiencias: nombres(t.custom_audiences), excluidas: nombres(t.excluded_custom_audiences), intereses: Array.from(new Set(intereses)),
      plataformas: (t.publisher_platforms ?? []).map((x: string) => PLATAFORMA[x] ?? x),
      posiciones: [...(t.facebook_positions ?? []), ...(t.instagram_positions ?? [])].map((x: string) => x),
      advantage: t.targeting_automation?.advantage_audience == null ? null : t.targeting_automation.advantage_audience === 1,
    };
  } catch { return null; }
}
/** Alcance por campaña: Meta lo da sin contar dos veces a la misma persona. */
const CAMPOS_CAMPANA = ['campaign_id', 'reach'];

const CAMPOS_DESGLOSE = [
  'account_id', 'ad_id', 'age', 'gender', 'spend', 'impressions', 'reach', 'frequency', 'clicks',
  'video_thruplay_watched_actions_video_view', 'actions_lead', 'actions_onsite_conversion_messaging_conversation_started_7d',
  'video_avg_time_watched_actions_video_view', 'video_play_actions_video_view',
  'video_p25_watched_actions_video_view', 'video_p50_watched_actions_video_view', 'video_p75_watched_actions_video_view',
  'video_p95_watched_actions_video_view', 'video_p100_watched_actions_video_view',
];

/**
 * Unidades verificadas con datos reales de Windsor:
 * presupuestos de conjunto y diario de campaña en centavos; presupuesto total de campaña en pesos.
 */
const UNIDAD: Record<string, number> = { campaign_daily_budget: 100, campaign_lifetime_budget: 1, adset_daily_budget: 100, adset_lifetime_budget: 100 };
const presu = (f: Fila, campo: string) => n(f[campo]) / (UNIDAD[campo] ?? 1);

function venceYa(v: unknown): boolean {
  const t = v == null || v === '' ? NaN : Date.parse(String(v));
  return Number.isFinite(t) && t < Date.now();
}
function entrega(status: unknown, fin: unknown): string {
  const s = String(status ?? '').toUpperCase();
  if (s === 'ACTIVE') return venceYa(fin) ? 'recently_completed' : 'active';
  if (s.includes('PAUSED')) return 'inactive';
  if (s === 'DISAPPROVED') return 'rejected';
  if (s === 'ARCHIVED' || s === 'DELETED') return 'archived';
  return s.toLowerCase() || '—';
}
function ficha(f: Fila, paginaId: string): import('../tipos').FichaAnuncio {
  const cDia = presu(f, 'campaign_daily_budget'), cTot = presu(f, 'campaign_lifetime_budget');
  const aDia = presu(f, 'adset_daily_budget'), aTot = presu(f, 'adset_lifetime_budget');
  const cbo = cDia > 0 || cTot > 0;
  const finCampana = f.campaign_stop_time;
  const estadoAd = entrega(f.effective_status, f.adset_end_time ?? finCampana);
  return {
    campanaId: String(f.campaign_id ?? ''), conjuntoId: String(f.adset_id ?? ''), conjunto: String(f.adset_name ?? ''),
    paginaId, objetivoCodigo: String(f.objective ?? ''),
    estadoEntrega: estadoAd === 'recently_completed' ? 'not_delivering' : estadoAd,
    entregaCampana: entrega(f.campaign_effective_status ?? f.effective_status, finCampana),
    atribucion: '7 días tras clic o 1 día tras visualización',
    presupuestoCampana: cbo ? r2(cDia || cTot) : null,
    tipoPresupuestoCampana: cbo ? (cDia > 0 ? 'Diario' : 'Total') : 'Con el presupuesto del conjunto de anuncios',
    presupuestoConjunto: cbo ? 'Con el presupuesto de la campaña' : String(r2(aDia || aTot) || ''),
    tipoPresupuestoConjunto: cbo ? (cDia > 0 ? 'Diario' : 'Total') : aDia > 0 ? 'Diario' : aTot > 0 ? 'Total' : '',
    tipoCompra: String(f.buying_type ?? 'AUCTION'),
    calidad: String(f.quality_ranking ?? ''), interaccion: String(f.engagement_rate_ranking ?? ''), conversion: String(f.conversion_rate_ranking ?? ''),
    cuentaNombre: String(f.account_name ?? ''), cuentaId: idCuenta(f.account_id), moneda: String(f.account_currency ?? 'MXN'),
  };
}

type Fila = Record<string, unknown>;
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const r2 = (x: number) => Math.round(x * 100) / 100;
const idCuenta = (v: unknown) => String(v ?? '').replace(/^act_/, '');

async function windsor(campos: string[], periodo: Periodo): Promise<Fila[]> {
  const key = process.env.WINDSOR_API_KEY;
  if (!key) throw new Error('Falta WINDSOR_API_KEY en Vercel.');
  const base = process.env.WINDSOR_BASE_URL || 'https://connectors.windsor.ai';
  // Los periodos incluyen el día de hoy (sufijo T de Windsor) para cuadrar con Ads Manager.
  const r = leerRango(periodo);
  const preset = /^last_\d+d$/.test(periodo) ? `${periodo}T` : periodo;
  const params = new URLSearchParams({ api_key: key, fields: campos.join(',') });
  if (r) { params.set('date_from', r.inicio); params.set('date_to', r.fin); }
  else params.set('date_preset', preset);
  const res = await fetch(`${base}/facebook?${params}`, { cache: 'no-store', signal: AbortSignal.timeout(120_000) });
  if (!res.ok) {
    const txt = (await res.text().catch(() => '')).slice(0, 200);
    const viejo = r && (Date.parse(hoyMx()) - Date.parse(r.inicio)) / 864e5 > 29;
    if (/trial|30 days/i.test(txt)) throw new Error('Tu plan de prueba de Windsor solo trae los últimos 30 días. Para fechas más antiguas hay que contratar un plan de pago de Windsor.');
    throw new Error(`Windsor respondió ${res.status}${txt ? `: ${txt}` : ''}${viejo ? ' · Si tu plan de Windsor es de prueba, solo trae los últimos 30 días.' : ''}`);
  }
  const j = (await res.json()) as unknown;
  if (Array.isArray(j)) return j as Fila[];
  const o = j as { data?: unknown; error?: unknown };
  if (o?.error) {
    const txt = typeof o.error === 'string' ? o.error : JSON.stringify(o.error);
    if (/trial|30 days/i.test(txt)) throw new Error('Tu plan de prueba de Windsor solo trae los últimos 30 días. Para fechas más antiguas hay que contratar un plan de pago de Windsor.');
    throw new Error(`Windsor: ${txt}`);
  }
  return Array.isArray(o?.data) ? (o.data as Fila[]) : [];
}

const SUMABLES = new Set(['spend', 'impressions', 'reach', 'clicks', 'actions_video_view', 'video_thruplay_watched_actions_video_view', 'actions_post_engagement',
  'actions_lead', 'actions_onsite_conversion_messaging_conversation_started_7d', 'actions_click_to_call_native_call_placed', 'video_play_actions_video_view',
  'video_p25_watched_actions_video_view', 'video_p50_watched_actions_video_view', 'video_p75_watched_actions_video_view', 'video_p95_watched_actions_video_view', 'video_p100_watched_actions_video_view']);
const ESTADO: Record<string, Anuncio['estado']> = { ACTIVE: 'activo', PAUSED: 'pausado', CAMPAIGN_PAUSED: 'pausado', ADSET_PAUSED: 'pausado' };
const OBJETIVO: Record<string, string> = {
  OUTCOME_ENGAGEMENT: 'Interacción', OUTCOME_AWARENESS: 'Reconocimiento', OUTCOME_TRAFFIC: 'Tráfico',
  OUTCOME_LEADS: 'Clientes potenciales', OUTCOME_SALES: 'Ventas', OUTCOME_APP_PROMOTION: 'Promoción de app',
};
const RANK: Record<string, string> = {
  ABOVE_AVERAGE: 'Superior al promedio', AVERAGE: 'Promedio', BELOW_AVERAGE_35: 'Inferior (35% más bajo)',
  BELOW_AVERAGE_20: 'Inferior (20% más bajo)', BELOW_AVERAGE_10: 'Inferior (10% más bajo)', UNKNOWN: '—',
};

/** Qué cuenta como "resultado" para cada anuncio. */
function tipoResultado(f: Fila): { tipo: string; campo: string } {
  if (n(f.video_thruplay_watched_actions_video_view) > 0) return { tipo: 'ThruPlay', campo: 'video_thruplay_watched_actions_video_view' };
  if (n(f.actions_lead) > 0) return { tipo: 'Lead', campo: 'actions_lead' };
  if (n(f.actions_onsite_conversion_messaging_conversation_started_7d) > 0) return { tipo: 'Conversación', campo: 'actions_onsite_conversion_messaging_conversation_started_7d' };
  return { tipo: 'Alcance', campo: 'reach' };
}

const EDADES = new Set(['18-24', '25-34', '35-44', '45-54', '55-64', '65+']);
const SEXO: Record<string, FilaDesglose['sexo']> = { male: 'Hombre', female: 'Mujer' };

export async function sincronizarPeriodo(periodo: Periodo): Promise<{ filas: number }> {
  try {
    const opcional = (campos: string[]) => windsor(campos, periodo).catch((e) => { console.error('Windsor (opcional):', e); return [] as Fila[]; });
    const [ads, desg, regs, ubics, camps] = await Promise.all([
      windsor(CAMPOS_ANUNCIO, periodo), windsor(CAMPOS_DESGLOSE, periodo), opcional(CAMPOS_REGION), opcional(CAMPOS_UBICACION), opcional(CAMPOS_CAMPANA),
    ]);
    const conGasto = ads.filter((f) => f.ad_id && n(f.spend) > 0);

    // Varias filas del mismo anuncio (raro) se suman.
    const porId = new Map<string, Fila>();
    for (const f of conGasto) {
      const id = String(f.ad_id);
      const prev = porId.get(id);
      if (!prev) porId.set(id, { ...f });
      else for (const k of Object.keys(f)) if (typeof f[k] === 'number' && SUMABLES.has(k)) prev[k] = n(prev[k]) + n(f[k]);
    }

    const anuncios: Anuncio[] = [];
    const rango = fechasPeriodo(periodo);
    const detalles: Record<string, DetalleAnuncio> = {};
    const cuentas = new Map<string, { nombre: string; moneda: string }>();
    const paginas = new Set<string>();

    for (const f of ads) {
      const cid = idCuenta(f.account_id);
      if (cid) cuentas.set(cid, { nombre: String(f.account_name ?? cid), moneda: String(f.account_currency ?? 'MXN') });
    }

    for (const [id, f] of porId) {
      const story = String(f.effective_object_story_id ?? '');
      const paginaId = story.includes('_') ? story.split('_')[0] : '';
      if (paginaId) paginas.add(paginaId);
      const enlaceFacebook = /^\d+_\d+$/.test(story) ? `https://www.facebook.com/${story}` : undefined;
      const enlaceInstagram = typeof f.instagram_permalink_url === 'string' && f.instagram_permalink_url.startsWith('https://') ? f.instagram_permalink_url : undefined;
      // Si el anuncio usa una publicación de Instagram, ese es el enlace principal.
      const enlace = enlaceInstagram ?? enlaceFacebook;
      const cuentaId = idCuenta(f.account_id);
      const tr = tipoResultado(f);
      anuncios.push({
        id, nombre: String(f.ad_name ?? ''), campana: String(f.campaign ?? ''), conjunto: String(f.adset_name ?? ''), cuentaId,
        pagina: paginaId || '—', paginaId: paginaId || undefined,
        objetivo: OBJETIVO[String(f.objective)] ?? String(f.objective ?? ''),
        estado: ESTADO[String(f.effective_status)] ?? 'terminado', enlace, enlaceFacebook, enlaceInstagram,
        inversion: r2(n(f.spend)), impresiones: n(f.impressions), alcance: n(f.reach), frecuencia: r2(n(f.frequency)), clics: n(f.clicks),
        resultados: n(f[tr.campo]), tipoResultado: tr.tipo,
        reproducciones3s: n(f.actions_video_view), thruplays: n(f.video_thruplay_watched_actions_video_view), interacciones: n(f.actions_post_engagement),
        leads: n(f.actions_lead), mensajes: n(f.actions_onsite_conversion_messaging_conversation_started_7d), llamadas: n(f.actions_click_to_call_native_call_placed),
        calidad: { calidad: RANK[String(f.quality_ranking)] ?? '—', interaccion: RANK[String(f.engagement_rate_ranking)] ?? '—', conversion: RANK[String(f.conversion_rate_ranking)] ?? '—' },
      });
      const fi = ficha(f, paginaId);
      const preview = typeof f.ad_preview_shareable_link === 'string' && f.ad_preview_shareable_link.startsWith('https://') ? f.ad_preview_shareable_link : '';
      detalles[id] = {
        pagina: paginaId, enlace: enlace ?? preview, tipoResultado: tr.tipo,
        inicio: rango.inicio, fin: rango.fin, presupuesto: fi.presupuestoCampana ?? 0, ficha: fi,
        formato: String(f.object_type ?? ''), segmentacion: resumirSegmentacion(f.adset_targeting),
        cobro: String(f.adset_billing_event ?? ''), puja: String(f.adset_bid_strategy ?? ''),
        inicioConjunto: String(f.adset_start_time ?? ''), finConjunto: String(f.adset_end_time ?? ''),
        regiones: [], ubicaciones: [],
        video: {
          p25: n(f.video_p25_watched_actions_video_view), p50: n(f.video_p50_watched_actions_video_view), p75: n(f.video_p75_watched_actions_video_view),
          p95: n(f.video_p95_watched_actions_video_view), p100: n(f.video_p100_watched_actions_video_view),
          reproducciones: n(f.video_play_actions_video_view) || n(f.actions_video_view), tiempoPromedio: r2(n(f.video_avg_time_watched_actions_video_view)),
        },
        desglose: [],
      };
    }

    for (const d of desg) {
      const id = String(d.ad_id ?? '');
      const det = detalles[id];
      const edad = String(d.age ?? '') || 'Unknown';
      if (!det) continue;
      const a = porId.get(id)!;
      const campo = tipoResultado(a).campo;
      det.desglose.push({
        edad: EDADES.has(edad) ? edad : 'Unknown', sexo: SEXO[String(d.gender)] ?? 'Sin dato', gasto: r2(n(d.spend)), resultados: n(d[campo]),
        impresiones: n(d.impressions), alcance: n(d.reach), frecuencia: n(d.frequency),
        tiempoPromedio: n(d.video_avg_time_watched_actions_video_view), thruplays: n(d.video_thruplay_watched_actions_video_view),
        reproducciones: n(d.video_play_actions_video_view), p25: n(d.video_p25_watched_actions_video_view), p50: n(d.video_p50_watched_actions_video_view),
        p75: n(d.video_p75_watched_actions_video_view), p95: n(d.video_p95_watched_actions_video_view), p100: n(d.video_p100_watched_actions_video_view),
      });
    }

    const resultadoDe = (fila: Fila, id: string) => {
      const a = porId.get(id);
      const campo = a ? tipoResultado(a).campo : 'reach';
      return campo === 'reach' ? n(fila.reach) : fila[campo] == null ? null : n(fila[campo]);
    };
    for (const r of regs) {
      const det = detalles[String(r.ad_id ?? '')];
      if (!det || n(r.spend) <= 0) continue;
      (det.regiones ??= []).push({ region: String(r.region ?? 'Unknown'), gasto: r2(n(r.spend)), impresiones: n(r.impressions), alcance: n(r.reach), resultados: resultadoDe(r, String(r.ad_id)) });
    }
    for (const u of ubics) {
      const det = detalles[String(u.ad_id ?? '')];
      if (!det || n(u.spend) <= 0) continue;
      (det.ubicaciones ??= []).push({
        plataforma: PLATAFORMA[String(u.publisher_platform)] ?? String(u.publisher_platform ?? ''), posicion: POSICION[String(u.platform_position)] ?? String(u.platform_position ?? ''),
        gasto: r2(n(u.spend)), impresiones: n(u.impressions), alcance: n(u.reach), resultados: resultadoDe(u, String(u.ad_id)) ?? 0,
      });
    }

    // Alcance deduplicado por campaña, para el total del reporte.
    const alcanceCamp = new Map<string, number>();
    for (const c of camps) if (c.campaign_id) alcanceCamp.set(String(c.campaign_id), (alcanceCamp.get(String(c.campaign_id)) ?? 0) + n(c.reach));
    const porCampana = new Map<string, number>();
    for (const det of Object.values(detalles)) { const c = det.ficha?.campanaId; if (c) porCampana.set(c, (porCampana.get(c) ?? 0) + 1); }
    for (const det of Object.values(detalles)) {
      const c = det.ficha?.campanaId;
      if (c && alcanceCamp.get(c)) { det.alcanceCampana = alcanceCamp.get(c); det.anunciosCampana = porCampana.get(c); }
    }

    await tx(async (db) => {
      await db.query('DELETE FROM anuncios WHERE periodo = $1', [periodo]);
      await db.query('DELETE FROM detalles WHERE periodo = $1', [periodo]);
      if (anuncios.length) {
        await db.query(`INSERT INTO anuncios (periodo, id, datos) SELECT $1, x->>'id', x FROM jsonb_array_elements($2::jsonb) x`, [periodo, JSON.stringify(anuncios)]);
        await db.query(`INSERT INTO detalles (periodo, id, datos) SELECT $1, k, v FROM jsonb_each($2::jsonb) AS t(k, v)`, [periodo, JSON.stringify(detalles)]);
      }
      // Orden fijo para que varias sincronizaciones en paralelo no se bloqueen entre sí.
      for (const [id, c] of [...cuentas].sort(([a], [b]) => a.localeCompare(b))) {
        await db.query('INSERT INTO cuentas (id, nombre, moneda, windsor_visto) VALUES ($1,$2,$3, now()) ON CONFLICT (id) DO UPDATE SET nombre = $2, moneda = $3, windsor_visto = now()', [id, c.nombre, c.moneda]);
      }
      for (const p of [...paginas].sort()) await db.query('INSERT INTO paginas (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [p]);
      await db.query(
        `INSERT INTO sync_log (periodo, at, ok, mensaje, filas) VALUES ($1, now(), true, $2, $3)
         ON CONFLICT (periodo) DO UPDATE SET at = now(), ok = true, mensaje = $2, filas = $3`,
        [periodo, `${anuncios.length} anuncios`, anuncios.length],
      );
    });
    return { filas: anuncios.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await q(
      `INSERT INTO sync_log (periodo, at, ok, mensaje) VALUES ($1, now(), false, $2)
       ON CONFLICT (periodo) DO UPDATE SET at = now(), ok = false, mensaje = $2`,
      [periodo, msg.slice(0, 300)],
    ).catch(() => {});
    throw e;
  }
}

/* =========================================================================
 * PRESUPUESTOS DESDE WINDSOR → gasto diario comprometido por cuenta (sin token de Meta).
 * Cuenta una sola vez cada campaña con presupuesto (CBO) o, si la campaña no tiene,
 * cada conjunto con presupuesto, siempre que tenga al menos un anuncio activo.
 * Presupuesto total: se reparte entre los días de inicio a fin (promedio diario).
 * ========================================================================= */

const CAMPOS_PRESUPUESTO = [
  'account_id', 'campaign_id', 'adset_id', 'effective_status', 'adset_effective_status', 'campaign_effective_status',
  'campaign_daily_budget', 'campaign_lifetime_budget', 'adset_daily_budget', 'adset_lifetime_budget',
  'adset_start_time', 'adset_end_time', 'campaign_start_time', 'campaign_stop_time', 'spend',
];

const pesos = presu;

function fecha(v: unknown): number | null {
  if (v == null || v === '') return null;
  const x = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : /^\d+$/.test(String(v)) ? Number(v) * 1000 : Date.parse(String(v));
  return Number.isFinite(x) ? x : null;
}
function diarioDeTotal(total: number, ini: unknown, fin: unknown): number {
  const a = fecha(ini), b = fecha(fin);
  if (!b || b < Date.now()) return 0; // ya terminó o sin fecha de fin
  const dias = Math.max(1, Math.round((b - (a ?? Date.now())) / 86400000));
  return total / dias;
}

export async function sincronizarPresupuestos(): Promise<{ cuentas: number }> {
  const filas = await windsor(CAMPOS_PRESUPUESTO, 'last_7dT' as Periodo);
  const activa = (f: Fila) => String(f.effective_status) === 'ACTIVE';
  const campanas = new Map<string, number>(); // campaign_id → diario
  const conjuntos = new Map<string, number>(); // adset_id → diario
  const cuentaDe = new Map<string, string>();
  const vistas = new Set<string>();

  for (const f of filas) {
    const cuenta = idCuenta(f.account_id);
    if (!cuenta) continue;
    vistas.add(cuenta);
    if (!activa(f)) continue;
    const cid = String(f.campaign_id ?? ''), aid = String(f.adset_id ?? '');
    if (pesos(f, 'campaign_daily_budget') > 0 || pesos(f, 'campaign_lifetime_budget') > 0) {
      if (cid && !campanas.has(cid)) {
        campanas.set(cid, pesos(f, 'campaign_daily_budget') || diarioDeTotal(pesos(f, 'campaign_lifetime_budget'), f.campaign_start_time, f.campaign_stop_time));
        cuentaDe.set(`c:${cid}`, cuenta);
      }
    } else if (aid && !conjuntos.has(aid)) {
      conjuntos.set(aid, pesos(f, 'adset_daily_budget') || diarioDeTotal(pesos(f, 'adset_lifetime_budget'), f.adset_start_time, f.adset_end_time));
      cuentaDe.set(`a:${aid}`, cuenta);
    }
  }

  const porCuenta = new Map<string, number>([...vistas].map((c) => [c, 0]));
  for (const [id, v] of campanas) { const c = cuentaDe.get(`c:${id}`)!; porCuenta.set(c, (porCuenta.get(c) ?? 0) + v); }
  for (const [id, v] of conjuntos) { const c = cuentaDe.get(`a:${id}`)!; porCuenta.set(c, (porCuenta.get(c) ?? 0) + v); }

  // Cuentas sin anuncios activos en Windsor: comprometido 0 (si ya se calculaba con Windsor).
  await q("UPDATE cuentas SET comprometido_diario = 0, actualizado = now() WHERE comprometido_origen = 'windsor' AND NOT (id = ANY($1))", [[...porCuenta.keys()]]);
  for (const [id, v] of porCuenta) {
    // Meta, si está conectado y leyó bien la cuenta, manda sobre Windsor.
    await q(
      `UPDATE cuentas SET comprometido_diario = $2, comprometido_origen = 'windsor', actualizado = now()
       WHERE id = $1 AND NOT (comprometido_origen = 'meta' AND COALESCE(meta_ok, false))`,
      [id, r2(v)],
    );
  }
  return { cuentas: porCuenta.size };
}

/* =========================================================================
 * META (opcional, con META_ACCESS_TOKEN) → límite diario, comprometido, gasto de hoy,
 * estado de la cuenta y nombres de páginas.
 * ========================================================================= */

async function graph<T>(ruta: string, params: Record<string, string> = {}): Promise<T> {
  const token = process.env.META_ACCESS_TOKEN!;
  const ver = process.env.META_API_VERSION || 'v25.0';
  const u = new URL(`${process.env.META_BASE_URL || 'https://graph.facebook.com'}/${ver}/${ruta}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const res = await fetch(u, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  const j = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok || j.error) throw new Error(`Meta: ${j.error?.message ?? res.status}`);
  return j;
}

async function todas<T>(ruta: string, params: Record<string, string>): Promise<T[]> {
  const out: T[] = [];
  let r = await graph<{ data: T[]; paging?: { cursors?: { after?: string }; next?: string } }>(ruta, { ...params, limit: '200' });
  out.push(...r.data);
  for (let i = 0; i < 20 && r.paging?.next && r.paging.cursors?.after; i++) {
    r = await graph(ruta, { ...params, limit: '200', after: r.paging.cursors.after });
    out.push(...r.data);
  }
  return out;
}

const diasRestantes = (fin?: string) => {
  if (!fin) return 30; // sin fecha de fin: se reparte en 30 días
  const d = Math.ceil((Date.parse(fin) - Date.now()) / 86400000);
  return Number.isFinite(d) && d > 0 ? d : 1;
};
const ESTADO_CUENTA: Record<number, string> = { 1: 'activa', 2: 'deshabilitada', 101: 'deshabilitada' };

/** Lee una cuenta con el token de Meta y guarda el resultado (lo usa la sincronización y el botón "Verificar"). */
export async function revisarCuentaMeta(id: string): Promise<{ ok: boolean; error?: string; nombre?: string }> {
  if (!process.env.META_ACCESS_TOKEN) return { ok: false, error: 'META_ACCESS_TOKEN no configurado en Vercel' };
  const activos = JSON.stringify(['ACTIVE']);
  try {
    const info = await graph<{ name?: string; account_status?: number; adtrust_dsl?: number | string; currency?: string }>(`act_${id}`, { fields: 'name,account_status,adtrust_dsl,currency' });
    type Presu = { id: string; daily_budget?: string; lifetime_budget?: string; budget_remaining?: string; stop_time?: string; end_time?: string; campaign_id?: string };
    const camps = await todas<Presu>(`act_${id}/campaigns`, { fields: 'daily_budget,lifetime_budget,budget_remaining,stop_time', effective_status: activos });
    const sets = await todas<Presu>(`act_${id}/adsets`, { fields: 'daily_budget,lifetime_budget,budget_remaining,end_time,campaign_id', effective_status: activos });
    const conPresupuesto = new Set(camps.filter((x) => n(x.daily_budget) > 0 || n(x.lifetime_budget) > 0).map((x) => x.id));
    let comprometido = 0;
    for (const x of camps) {
      if (n(x.daily_budget) > 0) comprometido += n(x.daily_budget) / 100;
      else if (n(x.lifetime_budget) > 0) comprometido += n(x.budget_remaining) / 100 / diasRestantes(x.stop_time);
    }
    for (const x of sets) {
      if (x.campaign_id && conPresupuesto.has(x.campaign_id)) continue; // ya contado a nivel campaña (CBO)
      if (n(x.daily_budget) > 0) comprometido += n(x.daily_budget) / 100;
      else if (n(x.lifetime_budget) > 0) comprometido += n(x.budget_remaining) / 100 / diasRestantes(x.end_time);
    }
    const hoy = await graph<{ data: { spend?: string }[] }>(`act_${id}/insights`, { fields: 'spend', date_preset: 'today' });
    const dsl = n(info.adtrust_dsl);
    await q(
      `UPDATE cuentas SET comprometido_diario = $2, comprometido_origen = 'meta', gasto_hoy = $3,
         estado = $4, limite_diario = CASE WHEN origen_limite = 'meta' THEN $5 ELSE limite_diario END,
         moneda = COALESCE($6, moneda), nombre = CASE WHEN nombre LIKE 'Cuenta %' AND $7 <> '' THEN $7 ELSE nombre END,
         meta_ok = true, meta_error = NULL, meta_revisado = now(), actualizado = now() WHERE id = $1`,
      [id, r2(comprometido), r2(n(hoy.data?.[0]?.spend)), ESTADO_CUENTA[n(info.account_status)] ?? 'restringida', dsl > 0 ? dsl : null, info.currency ?? null, info.name ?? ''],
    );
    return { ok: true, nombre: info.name };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await q('UPDATE cuentas SET meta_ok = false, meta_error = $2, meta_revisado = now() WHERE id = $1', [id, error.slice(0, 300)]).catch(() => {});
    return { ok: false, error };
  }
}

export async function sincronizarMeta(): Promise<{ cuentas: number; errores: string[] }> {
  if (!process.env.META_ACCESS_TOKEN) return { cuentas: 0, errores: ['META_ACCESS_TOKEN no configurado'] };
  const cuentas = await q<{ id: string; nombre: string }>('SELECT id, nombre FROM cuentas WHERE NOT oculta');
  const errores: string[] = [];
  for (const c of cuentas) {
    const r = await revisarCuentaMeta(c.id);
    if (!r.ok) errores.push(`${c.nombre} (${c.id}): ${r.error}`);
  }

  // Nombres de páginas que aún no tienen nombre
  try {
    const sinNombre = await q<{ id: string }>("SELECT id FROM paginas WHERE nombre = '' LIMIT 50");
    if (sinNombre.length) {
      const r = await graph<Record<string, { name?: string }>>('', { ids: sinNombre.map((p) => p.id).join(','), fields: 'name' });
      for (const [id, v] of Object.entries(r)) if (v?.name) await q('UPDATE paginas SET nombre = $2 WHERE id = $1 AND nombre = \'\'', [id, v.name]);
    }
  } catch (e) {
    errores.push(`páginas: ${e instanceof Error ? e.message : e}`);
  }
  return { cuentas: cuentas.length, errores };
}

/**
 * Rango elegido a mano: se trae de Windsor la primera vez que alguien lo pide
 * y se guarda. Si incluye hoy, se vuelve a traer cuando tiene más de una hora.
 */
export async function asegurarRango(periodo: Periodo): Promise<void> {
  const r = leerRango(periodo);
  if (!r) return;
  const [log] = await q<{ at: Date; ok: boolean }>('SELECT at, ok FROM sync_log WHERE periodo = $1', [periodo]);
  const viejo = !log || !log.ok || (r.fin >= hoyMx() && Date.now() - new Date(log.at).getTime() > 3600000);
  if (viejo) await sincronizarPeriodo(periodo);
}

/** Borra los rangos que nadie ha pedido en 7 días, para que la base no crezca sin fin. */
export async function limpiarRangos(): Promise<void> {
  const viejos = await q<{ periodo: string }>("SELECT periodo FROM sync_log WHERE periodo LIKE 'rango\\_%' AND at < now() - interval '7 days'");
  for (const { periodo } of viejos) {
    await q('DELETE FROM anuncios WHERE periodo = $1', [periodo]);
    await q('DELETE FROM detalles WHERE periodo = $1', [periodo]);
    await q('DELETE FROM sync_log WHERE periodo = $1', [periodo]);
  }
}
