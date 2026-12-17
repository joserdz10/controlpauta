'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDatos } from '@/lib/store';
import type { PlantillaReporte, SeccionReporte } from '@/lib/tipos';
import { anunciosDeCliente, nuevoId } from '@/lib/logica';
import { nombrePeriodo } from '@/lib/defaults';
import Reporte from '@/components/Reporte';

const SECCIONES: [SeccionReporte, string][] = [
  ['resumen', 'Resumen e indicadores'], ['edadSexo', 'Edad y sexo'], ['video', 'Retención de video'],
  ['calidad', 'Clasificaciones de calidad'], ['anuncios', 'Tabla por anuncio'], ['enlaces', 'Enlace a cada anuncio'],
];

function Reportes() {
  const params = useSearchParams();
  const { db, detalles, sync, periodo, guardarPlantilla, guardarMonitoreo } = useDatos();
  const router = useRouter();
  const [clienteId, setClienteId] = useState(params.get('cliente') ?? '');
  const [editando, setEditando] = useState<PlantillaReporte | null>(null);
  const [err, setErr] = useState('');
  const cliente = db.clientes.find((c) => c.id === clienteId) ?? db.clientes[0];
  const plantilla = db.plantillas.find((p) => p.id === cliente?.plantillaReporte) ?? db.plantillas[0];

  async function guardar() {
    if (!editando) return;
    try { await guardarPlantilla(editando); setEditando(null); setErr(''); } catch (e) { setErr(e instanceof Error ? e.message : 'No se pudo guardar'); }
  }

  return (
    <>
      <div className="barra">
        <h1>Reportes</h1>
        <div className="acciones">
          <button className="btn" onClick={() => setEditando({ id: nuevoId('p'), nombre: 'Nuevo formato', metricaPrincipal: 'resultados', secciones: ['resumen', 'anuncios'] })}>+ Formato</button>
          {plantilla && <button className="btn" onClick={() => setEditando(structuredClone(plantilla))}>Editar formato</button>}
          {cliente && <Link className="btn" href={`/portal?cliente=${cliente.id}`}>Ver como cliente</Link>}
        </div>
      </div>
      <div className="contenido">
        <div className="form no-print" style={{ marginBottom: 18 }}>
          <label className="campo">Cliente<select value={cliente?.id ?? ''} onChange={(e) => setClienteId(e.target.value)}>{db.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
          <label className="campo">Formato<input value={plantilla?.nombre ?? ''} readOnly /><span className="ayuda">Se cambia en la ficha del cliente. El periodo se elige arriba.</span></label>
        </div>

        {editando && (
          <section className="card no-print" style={{ marginBottom: 18, borderColor: 'var(--brand)' }}>
            <h2>Formato de reporte</h2>
            <div className="form" style={{ marginTop: 12 }}>
              <label className="campo">Nombre<input value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} /></label>
              <label className="campo">Métrica principal
                <select value={editando.metricaPrincipal} onChange={(e) => setEditando({ ...editando, metricaPrincipal: e.target.value as PlantillaReporte['metricaPrincipal'] })}>
                  <option value="thruplays">ThruPlays (video)</option><option value="alcance">Alcance</option><option value="resultados">Resultados (según objetivo)</option><option value="clics">Clics</option><option value="interacciones">Interacciones</option>
                </select>
              </label>
            </div>
            <div style={{ marginTop: 14 }} className="lista-chips">
              {SECCIONES.map(([s, l]) => { const on = editando.secciones.includes(s); return (
                <button key={s} className={`chip${on ? ' on' : ''}`} onClick={() => setEditando({ ...editando, secciones: on ? editando.secciones.filter((x) => x !== s) : [...editando.secciones, s] })}>{on ? '✓ ' : ''}{l}</button>
              ); })}
            </div>
            {err && <p className="small" style={{ color: 'var(--bad)' }}>{err}</p>}
            <div className="acciones" style={{ marginTop: 14 }}>
              <button className="btn" onClick={() => setEditando(null)}>Cancelar</button>
              <button className="btn btn-p" onClick={guardar}>Guardar formato</button>
            </div>
          </section>
        )}

        {!cliente || !plantilla ? <div className="card vacio">Da de alta un cliente para ver su reporte. <Link href="/admin/clientes/editar">Nuevo cliente</Link></div> : (
          <Reporte cliente={cliente} anuncios={anunciosDeCliente(db, cliente.id)} plantilla={plantilla} periodo={nombrePeriodo(periodo)}
            detalles={detalles} agencia={db.config.agencia} actualizado={sync.find((s) => s.periodo === periodo)?.at}
            onGuardarSeleccion={async (ids) => {
              const id = nuevoId('m');
              try {
                await guardarMonitoreo({ id, nombre: `${cliente.nombre} · selección del ${new Date().toLocaleDateString('es-MX')}`, clienteId: cliente.id, anuncios: ids, notas: '' });
                router.push(`/admin/monitoreo/ver?id=${id}`);
              } catch (e) { setErr(e instanceof Error ? e.message : 'No se pudo guardar'); }
            }} />
        )}
      </div>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="contenido muted">Cargando…</div>}><Reportes /></Suspense>;
}
