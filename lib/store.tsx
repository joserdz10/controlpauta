'use client';
/**
 * ALMACÉN DE DATOS DEL PANEL DE ADMINISTRACIÓN
 * Lee y guarda todo en el servidor (/api/admin/*). Las pantallas usan useDatos().
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Monitoreo, BaseDatos, Cliente, Configuracion, CuentaPublicitaria, DetalleAnuncio, EstadoSync, Pagina, Periodo, PlantillaReporte } from './tipos';
import { PERIODOS, esPeriodo, esRango, nombrePeriodo } from './defaults';

const VACIA: BaseDatos = {
  cuentas: [], clientes: [], anuncios: [], asignaciones: [], plantillas: [], paginas: [], monitoreos: [],
  config: { agencia: '', colorMarca: '#3d5afe', convencionNombres: '', windsorConectado: false, metaConectado: false, sincronizacionHora: '03:00' },
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  if (res.status === 401) { window.location.href = '/login'; throw new Error('Sesión expirada'); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j as { error?: string }).error || `Error ${res.status}`);
  return j as T;
}

interface Acciones {
  db: BaseDatos;
  /** Cuentas ocultas (no aparecen en el resto de la plataforma). */
  cuentasOcultas: CuentaPublicitaria[];
  detalles: Record<string, DetalleAnuncio>;
  sync: EstadoSync[];
  usuario: { nombre: string; correo: string } | null;
  periodo: Periodo;
  setPeriodo: (p: Periodo) => void;
  listo: boolean;
  cargando: boolean;
  error: string;
  recargar: () => Promise<void>;
  guardarCliente: (c: Cliente) => Promise<void>;
  borrarCliente: (id: string) => Promise<void>;
  asignar: (anuncioIds: string[], clienteId: string | null) => Promise<void>;
  quitarAsignaciones: (anuncioIds: string[]) => Promise<void>;
  guardarCuenta: (c: CuentaPublicitaria) => Promise<void>;
  accionCuenta: (accion: 'agregar' | 'verificar' | 'ocultar' | 'mostrar', id: string, nombre?: string) => Promise<{ id: string; meta: { ok: boolean; error?: string; nombre?: string } | null }>;
  guardarPlantilla: (p: PlantillaReporte) => Promise<void>;
  guardarConfig: (c: Partial<Configuracion>, paginas?: Pagina[]) => Promise<void>;
  sincronizar: (alAvanzar?: (texto: string) => void) => Promise<string[]>;
  guardarMonitoreo: (m: Monitoreo) => Promise<void>;
  borrarMonitoreo: (id: string) => Promise<void>;
}

const Ctx = createContext<Acciones | null>(null);

export function ProveedorDatos({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<BaseDatos>(VACIA);
  const [cuentasOcultas, setOcultas] = useState<CuentaPublicitaria[]>([]);
  /** El servidor manda todas las cuentas; aquí se separan las ocultas para que ninguna pantalla tenga que filtrarlas. */
  const ponerCuentas = useCallback((todas: CuentaPublicitaria[]) => {
    setOcultas(todas.filter((c) => c.oculta));
    setDb((d) => ({ ...d, cuentas: todas.filter((c) => !c.oculta) }));
  }, []);
  const [detalles, setDetalles] = useState<Record<string, DetalleAnuncio>>({});
  const [sync, setSync] = useState<EstadoSync[]>([]);
  const [usuario, setUsuario] = useState<Acciones['usuario']>(null);
  const [periodo, setPeriodoState] = useState<Periodo>('last_30d');
  const [listo, setListo] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async (p: Periodo) => {
    setCargando(true);
    try {
      const r = await api<{ db: BaseDatos; detalles: Record<string, DetalleAnuncio>; sync: EstadoSync[]; usuario: Acciones['usuario'] }>(`/api/admin/datos?periodo=${p}`);
      setDb(r.db); ponerCuentas(r.db.cuentas); setDetalles(r.detalles); setSync(r.sync); setUsuario(r.usuario); setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los datos');
    } finally {
      setCargando(false); setListo(true);
    }
  }, [ponerCuentas]);

  useEffect(() => {
    let p: Periodo = 'last_30d';
    try { const g = localStorage.getItem('pautas-periodo'); if (g && esPeriodo(g)) p = g; } catch { /* */ }
    setPeriodoState(p);
    cargar(p);
  }, [cargar]);

  const setPeriodo = useCallback((p: Periodo) => {
    setPeriodoState(p);
    try { localStorage.setItem('pautas-periodo', p); } catch { /* */ }
    cargar(p);
  }, [cargar]);

  const recargar = useCallback(() => cargar(periodo), [cargar, periodo]);

  const guardarCliente = useCallback(async (c: Cliente) => {
    const r = await api<{ clientes: Cliente[] }>('/api/admin/clientes', { method: 'PUT', body: JSON.stringify(c) });
    setDb((d) => ({ ...d, clientes: r.clientes }));
  }, []);
  const borrarCliente = useCallback(async (id: string) => {
    await api(`/api/admin/clientes?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    setDb((d) => ({ ...d, clientes: d.clientes.filter((x) => x.id !== id), asignaciones: d.asignaciones.filter((a) => a.clienteId !== id) }));
  }, []);
  const asignar = useCallback(async (ids: string[], clienteId: string | null) => {
    await api('/api/admin/asignaciones', { method: 'POST', body: JSON.stringify({ ids, clienteId }) });
    const fecha = new Date().toISOString();
    setDb((d) => ({ ...d, asignaciones: [...d.asignaciones.filter((a) => !ids.includes(a.anuncioId)), ...ids.map((anuncioId) => ({ anuncioId, clienteId, fecha }))] }));
  }, []);
  const quitarAsignaciones = useCallback(async (ids: string[]) => {
    await api('/api/admin/asignaciones', { method: 'DELETE', body: JSON.stringify({ ids }) });
    setDb((d) => ({ ...d, asignaciones: d.asignaciones.filter((a) => !ids.includes(a.anuncioId)) }));
  }, []);
  const guardarCuenta = useCallback(async (c: CuentaPublicitaria) => {
    const r = await api<{ cuentas: CuentaPublicitaria[] }>('/api/admin/cuentas', { method: 'PUT', body: JSON.stringify(c) });
    ponerCuentas(r.cuentas);
  }, [ponerCuentas]);
  const accionCuenta = useCallback(async (accion: 'agregar' | 'verificar' | 'ocultar' | 'mostrar', id: string, nombre?: string) => {
    const r = await api<{ id: string; meta: { ok: boolean; error?: string; nombre?: string } | null; cuentas: CuentaPublicitaria[] }>('/api/admin/cuentas', { method: 'POST', body: JSON.stringify({ accion, id, nombre }) });
    ponerCuentas(r.cuentas);
    return { id: r.id, meta: r.meta };
  }, [ponerCuentas]);
  const guardarPlantilla = useCallback(async (p: PlantillaReporte) => {
    const r = await api<{ plantillas: PlantillaReporte[] }>('/api/admin/plantillas', { method: 'PUT', body: JSON.stringify(p) });
    setDb((d) => ({ ...d, plantillas: r.plantillas }));
  }, []);
  const guardarConfig = useCallback(async (c: Partial<Configuracion>, paginas?: Pagina[]) => {
    const r = await api<{ config: Configuracion; paginas: Pagina[] }>('/api/admin/config', { method: 'PUT', body: JSON.stringify({ config: c, paginas }) });
    // Aplica al momento los nombres de página a los anuncios que ya están cargados.
    const nombre = new Map(r.paginas.filter((p) => p.nombre.trim()).map((p) => [p.id, p.nombre.trim()]));
    setDb((d) => ({
      ...d, config: r.config, paginas: r.paginas,
      anuncios: d.anuncios.map((a) => (a.paginaId ? { ...a, pagina: nombre.get(a.paginaId) ?? a.paginaId } : a)),
    }));
  }, []);

  const guardarMonitoreo = useCallback(async (m: Monitoreo) => {
    const r = await api<{ monitoreos: Monitoreo[] }>('/api/admin/monitoreos', { method: 'PUT', body: JSON.stringify(m) });
    setDb((d) => ({ ...d, monitoreos: r.monitoreos }));
  }, []);
  const borrarMonitoreo = useCallback(async (id: string) => {
    const r = await api<{ monitoreos: Monitoreo[] }>(`/api/admin/monitoreos?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    setDb((d) => ({ ...d, monitoreos: r.monitoreos }));
  }, []);

  /** Actualiza todos los periodos (uno por llamada) y, si hay token, los datos de Meta. */
  const sincronizar = useCallback(async (alAvanzar?: (t: string) => void) => {
    const errores: string[] = [];
    const lista: [string, string][] = Object.entries(PERIODOS);
    if (esRango(periodo)) lista.push([periodo, nombrePeriodo(periodo)]);
    for (const [p, nombre] of lista) {
      alAvanzar?.(`Actualizando ${nombre.toLowerCase()}…`);
      try { await api('/api/admin/sync', { method: 'POST', body: JSON.stringify({ periodo: p }) }); }
      catch (e) { errores.push(`${nombre}: ${e instanceof Error ? e.message : e}`); }
    }
    alAvanzar?.('Calculando presupuestos comprometidos…');
    try { await api('/api/admin/sync', { method: 'POST', body: JSON.stringify({ presupuestos: true }) }); }
    catch (e) { errores.push(`Presupuestos: ${e instanceof Error ? e.message : e}`); }
    if (db.config.metaConectado) {
      alAvanzar?.('Leyendo topes y presupuestos de Meta…');
      try {
        const r = await api<{ errores: string[] }>('/api/admin/sync', { method: 'POST', body: JSON.stringify({ meta: true }) });
        errores.push(...r.errores.map((x) => `Meta ${x}`));
      } catch (e) { errores.push(`Meta: ${e instanceof Error ? e.message : e}`); }
    }
    alAvanzar?.('');
    await cargar(periodo);
    return errores;
  }, [cargar, periodo, db.config.metaConectado]);

  const valor = useMemo(() => ({
    db, cuentasOcultas, detalles, sync, usuario, periodo, setPeriodo, listo, cargando, error, recargar,
    guardarCliente, borrarCliente, asignar, quitarAsignaciones, guardarCuenta, accionCuenta, guardarPlantilla, guardarConfig, sincronizar, guardarMonitoreo, borrarMonitoreo,
  }), [guardarMonitoreo, borrarMonitoreo, accionCuenta, cuentasOcultas, db, detalles, sync, usuario, periodo, setPeriodo, listo, cargando, error, recargar, guardarCliente, borrarCliente, asignar, quitarAsignaciones, guardarCuenta, guardarPlantilla, guardarConfig, sincronizar]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useDatos() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDatos debe usarse dentro de <ProveedorDatos>');
  return v;
}
