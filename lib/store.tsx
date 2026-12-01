'use client';
/**
 * ALMACÉN DE DATOS DEL FRONTEND
 * Hoy guarda todo en el navegador (localStorage) para que la demo funcione sin servidor.
 * Cuando exista el backend, cada acción de aquí se cambia por una llamada a la API
 * (la lista de endpoints está en docs/BACKEND.md). Las pantallas no cambian.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { BaseDatos, Cliente, Configuracion, CuentaPublicitaria, PlantillaReporte } from './tipos';
import { BASE_INICIAL } from './mock/datos';

const LLAVE = 'pautas-demo-v1';

interface Acciones {
  db: BaseDatos;
  listo: boolean;
  guardarCliente: (c: Cliente) => void;
  borrarCliente: (id: string) => void;
  asignar: (anuncioIds: string[], clienteId: string | null) => void;
  quitarAsignacion: (anuncioId: string) => void;
  guardarCuenta: (c: CuentaPublicitaria) => void;
  guardarPlantilla: (p: PlantillaReporte) => void;
  guardarConfig: (c: Partial<Configuracion>) => void;
  reiniciarDemo: () => void;
}

const Ctx = createContext<Acciones | null>(null);

export function ProveedorDatos({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<BaseDatos>(BASE_INICIAL);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LLAVE);
      if (raw) {
        const guardado = JSON.parse(raw) as Partial<BaseDatos>;
        // Los anuncios siempre vienen "de Meta" (no se editan): se toman de los datos base.
        setDb({ ...BASE_INICIAL, ...guardado, anuncios: BASE_INICIAL.anuncios });
      }
    } catch { /* datos dañados: se usa la base */ }
    setListo(true);
  }, []);

  useEffect(() => {
    if (!listo) return;
    try {
      const { anuncios: _omit, ...resto } = db;
      localStorage.setItem(LLAVE, JSON.stringify(resto));
    } catch { /* sin espacio o modo privado */ }
  }, [db, listo]);

  const guardarCliente = useCallback((c: Cliente) => setDb((d) => ({
    ...d, clientes: d.clientes.some((x) => x.id === c.id) ? d.clientes.map((x) => (x.id === c.id ? c : x)) : [...d.clientes, c],
  })), []);
  const borrarCliente = useCallback((id: string) => setDb((d) => ({
    ...d, clientes: d.clientes.filter((x) => x.id !== id), asignaciones: d.asignaciones.filter((a) => a.clienteId !== id),
  })), []);
  const asignar = useCallback((ids: string[], clienteId: string | null) => setDb((d) => {
    const fecha = new Date().toISOString();
    const resto = d.asignaciones.filter((a) => !ids.includes(a.anuncioId));
    return { ...d, asignaciones: [...resto, ...ids.map((anuncioId) => ({ anuncioId, clienteId, fecha }))] };
  }), []);
  const quitarAsignacion = useCallback((anuncioId: string) => setDb((d) => ({
    ...d, asignaciones: d.asignaciones.filter((a) => a.anuncioId !== anuncioId),
  })), []);
  const guardarCuenta = useCallback((c: CuentaPublicitaria) => setDb((d) => ({ ...d, cuentas: d.cuentas.map((x) => (x.id === c.id ? c : x)) })), []);
  const guardarPlantilla = useCallback((p: PlantillaReporte) => setDb((d) => ({
    ...d, plantillas: d.plantillas.some((x) => x.id === p.id) ? d.plantillas.map((x) => (x.id === p.id ? p : x)) : [...d.plantillas, p],
  })), []);
  const guardarConfig = useCallback((c: Partial<Configuracion>) => setDb((d) => ({ ...d, config: { ...d.config, ...c } })), []);
  const reiniciarDemo = useCallback(() => { localStorage.removeItem(LLAVE); setDb(BASE_INICIAL); }, []);

  const valor = useMemo(
    () => ({ db, listo, guardarCliente, borrarCliente, asignar, quitarAsignacion, guardarCuenta, guardarPlantilla, guardarConfig, reiniciarDemo }),
    [db, listo, guardarCliente, borrarCliente, asignar, quitarAsignacion, guardarCuenta, guardarPlantilla, guardarConfig, reiniciarDemo],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useDatos() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDatos debe usarse dentro de <ProveedorDatos>');
  return v;
}
