'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useDatos } from '@/lib/store';
import { resolverAnuncio } from '@/lib/logica';

const NAV = [
  { grupo: 'General' },
  { href: '/admin', label: 'Inicio' },
  { grupo: 'Captura' },
  { href: '/admin/clientes', label: 'Clientes' },
  { href: '/admin/anuncios', label: 'Anuncios', badge: true },
  { href: '/admin/cuentas', label: 'Cuentas y topes' },
  { grupo: 'Análisis' },
  { href: '/admin/planificador', label: '¿Dónde lo pauto?' },
  { href: '/admin/reportes', label: 'Reportes' },
  { grupo: 'Sistema' },
  { href: '/admin/configuracion', label: 'Configuración' },
] as const;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { db } = useDatos();
  const pendientes = db.anuncios.filter((a) => {
    const o = resolverAnuncio(a, db.clientes, db.asignaciones).origen;
    return o === 'sin-cliente' || o === 'conflicto';
  }).length;

  return (
    <div className="app">
      <aside className="side">
        <div className="logo">pautas<span>.</span></div>
        <nav className="nav">
          {NAV.map((n, i) =>
            'grupo' in n ? (
              <div key={i} className="grupo">{n.grupo}</div>
            ) : (
              <Link key={n.href} href={n.href} className={(n.href === '/admin' ? path === '/admin' : path.startsWith(n.href)) ? 'on' : ''}>
                <span>{n.label}</span>
                {'badge' in n && pendientes > 0 && <span className="count" title="Anuncios sin cliente">{pendientes}</span>}
              </Link>
            ),
          )}
        </nav>
        <div className="pie">
          Administrador · <Link href="/login">Salir</Link>
        </div>
      </aside>
      <div className="main">
        <div className="demo">Versión de prueba: los cambios se guardan solo en este navegador. Los anuncios son tus datos reales de los últimos 30 días; los topes, clientes y usuarios son de ejemplo.</div>
        {children}
      </div>
    </div>
  );
}
