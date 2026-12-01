'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useDatos } from '@/lib/store';
import { anunciosDeCliente } from '@/lib/logica';
import Reporte from '@/components/Reporte';

const PERIODOS = ['Últimos 7 días', 'Últimos 14 días', 'Últimos 30 días', 'Mes pasado'];

function Portal() {
  const params = useSearchParams();
  const { db, listo } = useDatos();
  const [periodo, setPeriodo] = useState('Últimos 30 días');
  // DEMO: el cliente viene en la URL. Con backend sale de la sesión y el servidor solo entrega SUS anuncios.
  const cliente = db.clientes.find((c) => c.id === params.get('c') && c.activo);
  if (!listo) return <div className="contenido muted">Cargando…</div>;
  if (!cliente) return <main className="login"><div className="card">Acceso no válido. <Link href="/login">Volver a entrar</Link></div></main>;
  const plantilla = db.plantillas.find((p) => p.id === cliente.plantillaReporte) ?? db.plantillas[0];

  return (
    <>
      <header className="barra">
        <div className="logo" style={{ padding: 0 }}>pautas<span>.</span></div>
        <div className="acciones">
          <select className="inp" style={{ width: 'auto' }} value={periodo} onChange={(e) => setPeriodo(e.target.value)} aria-label="Periodo">{PERIODOS.map((p) => <option key={p}>{p}</option>)}</select>
          <Link className="btn" href="/login">Salir</Link>
        </div>
      </header>
      <div className="demo">Vista de cliente (demo). Este usuario solo ve los anuncios asignados a {cliente.nombre}.</div>
      <main className="contenido" style={{ margin: '0 auto' }}>
        <Reporte cliente={cliente} anuncios={anunciosDeCliente(db, cliente.id)} plantilla={plantilla} periodo={periodo} />
      </main>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="contenido muted">Cargando…</div>}><Portal /></Suspense>;
}
