'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ProveedorDatos, useDatos } from '@/lib/store';
import { resolverAnuncio } from '@/lib/logica';
import { PERIODOS, fechasPeriodo } from '@/lib/defaults';
import type { Periodo } from '@/lib/tipos';

const NAV = [
  { grupo: 'General' },
  { href: '/admin', label: 'Inicio' },
  { grupo: 'Captura' },
  { href: '/admin/clientes', label: 'Clientes' },
  { href: '/admin/anuncios', label: 'Anuncios', badge: true },
  { href: '/admin/cuentas', label: 'Cuentas y topes' },
  { grupo: 'Análisis' },
  { href: '/admin/monitoreo', label: 'Monitoreo' },
  { href: '/admin/planificador', label: '¿Dónde lo pauto?' },
  { grupo: 'Pauta' },
  { href: '/admin/pautas', label: 'Crear y aprobar' },
  { href: '/admin/reportes', label: 'Reportes' },
  { grupo: 'Sistema' },
  { href: '/admin/configuracion', label: 'Configuración' },
] as const;

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const corta = (f: string) => `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1]}`;

function hace(iso: string | null) {
  if (!iso) return 'nunca';
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `hace ${h} h`;
  return new Date(iso).toLocaleDateString('es-MX');
}

function Estructura({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { db, sync, periodo, setPeriodo, cargando, error, sincronizar, usuario, listo } = useDatos();
  const [progreso, setProgreso] = useState('');
  const [erroresSync, setErroresSync] = useState<string[]>([]);
  const pendientes = db.anuncios.filter((a) => {
    const o = resolverAnuncio(a, db.clientes, db.asignaciones).origen;
    return o === 'sin-cliente' || o === 'conflicto';
  }).length;
  const est = sync.find((s) => s.periodo === periodo);
  const nunca = listo && sync.length > 0 && sync.every((s) => !s.at);

  async function actualizar() {
    setErroresSync([]);
    const errs = await sincronizar(setProgreso);
    setErroresSync(errs);
  }

  return (
    <div className="app">
      <aside className="side">
        <div className="logo">{db.config.agencia ? db.config.agencia.toLowerCase() : 'pautas'}<span>.</span></div>
        <nav className="nav">
          {NAV.map((n, i) =>
            'grupo' in n ? <div key={i} className="grupo">{n.grupo}</div> : (
              <Link key={n.href} href={n.href} className={(n.href === '/admin' ? path === '/admin' : path.startsWith(n.href)) ? 'on' : ''}>
                <span>{n.label}</span>
                {'badge' in n && pendientes > 0 && <span className="count" title="Anuncios sin cliente">{pendientes}</span>}
              </Link>
            ),
          )}
        </nav>
        <div className="pie">
          {usuario?.nombre || 'Administrador'}
          <form action="/api/auth/logout" method="post" style={{ display: 'inline' }}> · <button className="btn btn-sm" style={{ border: 0, padding: 0, color: 'var(--brand)', background: 'none' }}>Salir</button></form>
        </div>
      </aside>
      <div className="main">
        <div className="estado no-print">
          <label className="small muted" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>Periodo
            <select className="inp" style={{ width: 'auto', padding: '5px 8px' }} value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)} aria-label="Periodo">
              {Object.entries(PERIODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <span className="small muted">
            {(() => { const f = fechasPeriodo(periodo); return <>{corta(f.inicio)} – {corta(f.fin)} (incluye hoy) · </>; })()}
            {cargando ? 'Cargando…' : est?.at ? <>Datos de Meta actualizados {hace(est.at)}{!est.ok && <span style={{ color: 'var(--bad)' }}> · falló la última vez: {est.mensaje}</span>}</> : 'Este periodo aún no tiene datos'}
          </span>
          <span style={{ flex: 1 }} />
          {progreso ? <span className="small">{progreso}</span> : <button className="btn btn-sm" onClick={actualizar} disabled={!db.config.windsorConectado}>Actualizar ahora</button>}
        </div>
        {error && <div className="aviso bad">{error}</div>}
        {!cargando && !progreso && est?.at && Date.now() - new Date(est.at).getTime() > 3 * 3600000 && (
          <div className="aviso warn">Estos datos tienen más de 3 horas ({hace(est.at)}), por eso el gasto puede no cuadrar con el Administrador de anuncios. Da clic en <b>Actualizar ahora</b>; si se repite, revisa en Vercel → Settings → Cron Jobs que la actualización automática esté corriendo.</div>
        )}
        {!db.config.windsorConectado && listo && !error && <div className="aviso warn">Falta la variable WINDSOR_API_KEY en Vercel: sin ella no se pueden traer los anuncios.</div>}
        {nunca && db.config.windsorConectado && !progreso && <div className="aviso warn">Aún no hay datos. Da clic en <b>Actualizar ahora</b> para traer tus anuncios (tarda 1–3 minutos la primera vez).</div>}
        {erroresSync.length > 0 && <div className="aviso bad">Hubo problemas al actualizar:<ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{erroresSync.map((e, i) => <li key={i}>{e}</li>)}</ul></div>}
        {children}
      </div>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <ProveedorDatos><Estructura>{children}</Estructura></ProveedorDatos>;
}
