'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Reporte from '@/components/Reporte';
import { PERIODOS } from '@/lib/defaults';
import type { Anuncio, Cliente, DetalleAnuncio, Periodo, PlantillaReporte } from '@/lib/tipos';

interface Respuesta { cliente: Cliente; plantilla: PlantillaReporte; anuncios: Anuncio[]; detalles: Record<string, DetalleAnuncio>; actualizado: string | null; usuario: { nombre: string } }

function Portal() {
  const params = useSearchParams();
  const clienteAdmin = params.get('cliente'); // solo lo respeta el servidor si eres admin
  const [periodo, setPeriodo] = useState<Periodo>('last_30d');
  const [r, setR] = useState<Respuesta | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let vivo = true;
    setCargando(true); setError('');
    const qs = new URLSearchParams({ periodo, ...(clienteAdmin ? { cliente: clienteAdmin } : {}) });
    fetch(`/api/portal?${qs}`)
      .then(async (res) => {
        if (res.status === 401) { window.location.href = '/login'; return; }
        const j = await res.json();
        if (!vivo) return;
        if (!res.ok) throw new Error(j.error || 'Error');
        setR(j);
      })
      .catch((e) => vivo && setError(e.message || 'No se pudo cargar el reporte'))
      .finally(() => vivo && setCargando(false));
    return () => { vivo = false; };
  }, [periodo, clienteAdmin]);

  return (
    <>
      <header className="barra no-print">
        <div className="logo" style={{ padding: 0 }}>pautas<span>.</span></div>
        <div className="acciones">
          {clienteAdmin && <Link className="btn" href="/admin/reportes">← Volver al panel</Link>}
          <select className="inp" style={{ width: 'auto' }} value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)} aria-label="Periodo">
            {Object.entries(PERIODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          {!clienteAdmin && <form action="/api/auth/logout" method="post"><button className="btn">Salir</button></form>}
        </div>
      </header>
      {clienteAdmin && <div className="aviso warn no-print">Estás viendo exactamente lo que ve este cliente.</div>}
      <main className="contenido" style={{ margin: '0 auto' }}>
        {error ? <div className="card" style={{ color: 'var(--bad)' }}>{error}</div>
          : !r ? <div className="muted">Cargando tu reporte…</div>
          : <div style={{ opacity: cargando ? 0.5 : 1, transition: 'opacity .2s' }}>
              <Reporte cliente={r.cliente} anuncios={r.anuncios} plantilla={r.plantilla} periodo={PERIODOS[periodo]} detalles={r.detalles} actualizado={r.actualizado} />
            </div>}
      </main>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="contenido muted">Cargando…</div>}><Portal /></Suspense>;
}
