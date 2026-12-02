/**
 * Reglas de negocio puras (sin pantallas). El backend usará exactamente estas mismas funciones
 * para que lo que ves en la demo sea lo que el servidor aplique.
 */
import type { Anuncio, AsignacionManual, BaseDatos, Cliente, CuentaPublicitaria, ReglaAsignacion } from './tipos';

export const ETIQUETA_REGLA: Record<ReglaAsignacion['tipo'], string> = {
  prefijo: 'El nombre del anuncio empieza con',
  contiene: 'El nombre del anuncio contiene',
  pagina: 'La página de Facebook es (nombre o ID)',
  campana: 'El nombre de la campaña contiene',
};

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function cumpleRegla(a: Anuncio, r: ReglaAsignacion): boolean {
  const v = norm(r.valor);
  if (!v) return false;
  switch (r.tipo) {
    case 'prefijo': return norm(a.nombre).startsWith(v);
    case 'contiene': return norm(a.nombre).includes(v);
    case 'pagina': return norm(a.pagina) === v || norm(a.paginaId ?? '') === v;
    case 'campana': return norm(a.campana).includes(v);
  }
}

export function clientePorReglas(a: Anuncio, clientes: Cliente[]): Cliente[] {
  return clientes.filter(
    (c) => c.activo && (c.cuentas.length === 0 || c.cuentas.includes(a.cuentaId)) && c.reglas.some((r) => cumpleRegla(a, r)),
  );
}

export type Origen = 'manual' | 'regla' | 'conflicto' | 'sin-cliente' | 'ignorado';
export interface Resolucion { clienteId: string | null; origen: Origen; candidatos: Cliente[] }

/** ¿De quién es este anuncio? La asignación manual (por ID) manda; luego las reglas. */
export function resolverAnuncio(a: Anuncio, clientes: Cliente[], asignaciones: AsignacionManual[]): Resolucion {
  const man = asignaciones.find((x) => x.anuncioId === a.id);
  if (man) return { clienteId: man.clienteId, origen: man.clienteId ? 'manual' : 'ignorado', candidatos: [] };
  const cand = clientePorReglas(a, clientes);
  if (cand.length === 1) return { clienteId: cand[0].id, origen: 'regla', candidatos: cand };
  if (cand.length > 1) return { clienteId: null, origen: 'conflicto', candidatos: cand };
  return { clienteId: null, origen: 'sin-cliente', candidatos: [] };
}

export function anunciosDeCliente(db: BaseDatos, clienteId: string): Anuncio[] {
  return db.anuncios.filter((a) => resolverAnuncio(a, db.clientes, db.asignaciones).clienteId === clienteId);
}

export function totales(ads: Anuncio[]) {
  const s = (k: keyof Anuncio) => ads.reduce((t, a) => t + (Number(a[k]) || 0), 0);
  const inversion = s('inversion'), impresiones = s('impresiones'), clics = s('clics'), thruplays = s('thruplays');
  return {
    anuncios: ads.length, inversion, impresiones, clics, thruplays,
    alcanceSumado: s('alcance'), interacciones: s('interacciones'), reproducciones3s: s('reproducciones3s'),
    ctr: impresiones ? (clics / impresiones) * 100 : null,
    cpm: impresiones ? (inversion / impresiones) * 1000 : null,
    cpc: clics ? inversion / clics : null,
    costoThruplay: thruplays ? inversion / thruplays : null,
  };
}

/* ---------- Topes y planificador ---------- */

export function espacioLibre(c: CuentaPublicitaria): number | null {
  return c.limiteDiario == null ? null : Math.max(c.limiteDiario - c.comprometidoDiario, 0);
}
export function usoPct(c: CuentaPublicitaria): number | null {
  return c.limiteDiario ? Math.min((c.comprometidoDiario / c.limiteDiario) * 100, 100) : null;
}

export interface SolicitudPauta {
  clienteId: string;
  presupuesto: number;
  tipo: 'diario' | 'total';
  inicio: string;
  fin: string;
  objetivo: string; // 'Cualquiera' o el objetivo de Meta en español
}

export interface Recomendacion {
  cuenta: CuentaPublicitaria;
  diarioNecesario: number;
  libre: number | null;
  cabe: boolean;
  usoDespues: number | null;
  cpmHistorico: number | null;
  costoResultadoHistorico: number | null;
  puntaje: number;
  motivos: string[];
}

export function diasEntre(inicio: string, fin: string): number {
  const d = (Date.parse(fin) - Date.parse(inicio)) / 86400000 + 1;
  return Number.isFinite(d) && d > 0 ? Math.round(d) : 1;
}

/**
 * Ordena las cuentas para una pauta nueva:
 * 1) que quepa en el espacio libre diario, 2) que quede holgura, 3) mejor costo histórico para ese objetivo.
 */
export function recomendarCuentas(db: BaseDatos, s: SolicitudPauta): Recomendacion[] {
  const cliente = db.clientes.find((c) => c.id === s.clienteId);
  const diario = s.tipo === 'diario' ? s.presupuesto : s.presupuesto / diasEntre(s.inicio, s.fin);
  const recs = db.cuentas.map((cuenta): Recomendacion => {
    const ads = db.anuncios.filter((a) => a.cuentaId === cuenta.id && (s.objetivo === 'Cualquiera' || a.objetivo === s.objetivo));
    const t = totales(ads);
    const resultados = ads.reduce((x, a) => x + a.resultados, 0);
    const libre = espacioLibre(cuenta);
    const cabe = cuenta.estado === 'activa' && libre != null && libre >= diario;
    const usoDespues = cuenta.limiteDiario ? ((cuenta.comprometidoDiario + diario) / cuenta.limiteDiario) * 100 : null;
    const motivos: string[] = [];
    let puntaje = 0;

    if (cuenta.estado !== 'activa') motivos.push(`La cuenta está ${cuenta.estado}.`);
    else if (libre == null) motivos.push('No tiene tope diario capturado.');
    else if (!cabe) motivos.push(`No cabe: le quedan ${fmt(libre)} libres al día y necesitas ${fmt(diario)}.`);
    else {
      puntaje += 50;
      const holgura = 100 - (usoDespues ?? 100);
      puntaje += Math.max(0, holgura) * 0.3;
      motivos.push(`Cabe: quedaría al ${Math.round(usoDespues ?? 0)}% de su tope.`);
      if ((usoDespues ?? 0) > 85) motivos.push('Quedaría muy cerca del tope; cualquier aumento la satura.');
    }
    if (cliente && cliente.cuentas.includes(cuenta.id)) { puntaje += 10; motivos.push(`Ya es cuenta de ${cliente.nombre}.`); }
    if (t.cpm != null && cabe) motivos.push(`CPM histórico ${fmt(t.cpm)}${resultados ? `, costo por resultado ${fmt(t.inversion / resultados, 3)}` : ''}.`);
    if (ads.length === 0 && cabe) motivos.push('Sin historial reciente con este objetivo.');

    return { cuenta, diarioNecesario: diario, libre, cabe, usoDespues, cpmHistorico: t.cpm, costoResultadoHistorico: resultados ? t.inversion / resultados : null, puntaje, motivos };
  });

  // Entre las que caben, premia el costo por resultado más bajo.
  const validos = recs.filter((r) => r.cabe && r.costoResultadoHistorico != null).map((r) => r.costoResultadoHistorico!) ;
  if (validos.length) {
    const min = Math.min(...validos), max = Math.max(...validos);
    for (const r of recs) if (r.cabe && r.costoResultadoHistorico != null) r.puntaje += max === min ? 20 : 20 * (1 - (r.costoResultadoHistorico - min) / (max - min));
  }
  return recs.sort((a, b) => b.puntaje - a.puntaje);
}

/* ---------- Formatos ---------- */
const fMoney = (d = 2) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: d, maximumFractionDigits: d });
export const fmt = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? '—' : fMoney(d).format(v));
export const fint = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : new Intl.NumberFormat('es-MX').format(Math.round(v)));
export const fpct = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? '—' : `${v.toFixed(d)}%`);
export const nuevoId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;
