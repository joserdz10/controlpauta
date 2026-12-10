'use client';
import { useEffect, useState } from 'react';
import { ESTADOS, type EstadoPauta, type PautaSpec } from '@/lib/pauta';

/** Llamadas al servidor para pautas (mismo manejo de errores que el resto del panel). */
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: init?.body instanceof FormData ? init?.headers : { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  if (r.status === 401) { window.location.href = '/login'; throw new Error('Sesión expirada'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error || `Error ${r.status}`);
  return j as T;
}

export interface PautaCliente {
  id: string; clienteId: string | null; cuentaId: string | null; estado: EstadoPauta; spec: PautaSpec; version: number;
  creadoPor: string | null; creadoPorNombre: string; creado: string; actualizado: string;
  aprobadoPor: string | null; aprobadoPorNombre: string; aprobado: string | null; aprobadoChecks: Record<string, boolean> | null; vigente: boolean;
  activadoPor: string | null; activadoPorNombre: string; activado: string | null;
  meta: { imagenHash?: string; videoId?: string; creativoId?: string; campanaId?: string; conjuntoId?: string; anuncioId?: string; revision?: { at: string; anuncio: string; campana: string; avisos: string[] } };
  error: string | null;
}

export interface ConexionMeta {
  origen: 'variable' | 'conectado' | null; nombre: string | null; expira: string | null; diasRestantes: number | null;
  conectadoPor: string | null; conectado: string | null; permisos: string[]; appConfigurada: boolean;
}

export function EstadoTag({ e }: { e: EstadoPauta }) {
  const x = ESTADOS[e];
  return <span className={`tag ${x.clase}`} title={x.ayuda}>{x.texto}</span>;
}

export function useConexionMeta() {
  const [c, setC] = useState<ConexionMeta | null>(null);
  useEffect(() => { api<{ conexion: ConexionMeta }>('/api/admin/meta').then((r) => setC(r.conexion)).catch(() => setC(null)); }, []);
  return [c, setC] as const;
}

/** Aviso arriba de las pantallas de pautas si Meta no está conectado o el token vence pronto. */
export function AvisoMeta({ c }: { c: ConexionMeta | null }) {
  if (!c) return null;
  if (!c.origen) return <div className="aviso warn">Meta no está conectado: puedes preparar y aprobar pautas, pero para crearlas en Meta conecta tu usuario en <a href="/admin/configuracion">Configuración → Conexiones</a>.</div>;
  if (c.diasRestantes != null && c.diasRestantes < 10) return <div className="aviso warn">La conexión con Meta ({c.nombre}) vence en {Math.max(c.diasRestantes, 0)} días. Vuelve a conectarla en <a href="/admin/configuracion">Configuración</a> para no interrumpir la publicación ni la lectura de topes.</div>;
  return null;
}

export const fechaCorta = (f: string) => {
  const d = new Date(`${f}:00-06:00`);
  return Number.isFinite(d.getTime()) ? d.toLocaleString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : f;
};
export const cuando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
