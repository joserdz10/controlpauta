'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useDatos } from '@/lib/store';
import type { Cliente } from '@/lib/tipos';
import { nombrePeriodo } from '@/lib/defaults';
import Reporte from '@/components/Reporte';
import Recomendaciones from '@/components/Recomendaciones';

function Ver() {
  const params = useSearchParams();
  const { db, detalles, sync, periodo, listo } = useDatos();
  const m = db.monitoreos.find((x) => x.id === params.get('id'));
  const [vista, setVista] = useState(params.get('vista') === 'recomendaciones' ? 'recomendaciones' : 'reporte');
  const [plantillaId, setPlantillaId] = useState('');
  if (!listo) return <div className="contenido muted">Cargando…</div>;
  if (!m) return <div className="contenido">Ese monitoreo no existe. <Link href="/admin/monitoreo">Volver</Link></div>;

  const cliente = db.clientes.find((c) => c.id === m.clienteId);
  const anuncios = db.anuncios.filter((a) => m.anuncios.includes(a.id));
  const plantilla = db.plantillas.find((p) => p.id === (plantillaId || cliente?.plantillaReporte)) ?? db.plantillas[0];
  const comoCliente: Cliente = {
    id: m.id, nombre: m.nombre, contacto: '', telefono: '', color: cliente?.color ?? db.config.colorMarca, activo: true,
    cuentas: [], reglas: [], usuarios: [], plantillaReporte: plantilla?.id ?? '',
  };

  return (
    <>
      <div className="barra">
        <div><Link href="/admin/monitoreo" className="small">← Monitoreo</Link><h1>{m.nombre}</h1>
          <span className="muted small">{cliente ? `${cliente.nombre} · ` : ''}{m.anuncios.length} anuncios seleccionados · {anuncios.length} con datos en {nombrePeriodo(periodo).toLowerCase()}</span></div>
        <div className="acciones no-print">
          <div className="lista-chips">
            <button className={`chip${vista === 'reporte' ? ' on' : ''}`} onClick={() => setVista('reporte')}>Reporte</button>
            <button className={`chip${vista === 'recomendaciones' ? ' on' : ''}`} onClick={() => setVista('recomendaciones')}>Recomendaciones</button>
          </div>
          <Link className="btn" href={`/admin/monitoreo/editar?id=${m.id}`}>Editar selección</Link>
        </div>
      </div>
      <div className="contenido">
        {m.notas && <p className="muted" style={{ marginTop: 0 }}>{m.notas}</p>}
        {vista === 'reporte' ? (
          <>
            <label className="campo no-print" style={{ maxWidth: 320, marginBottom: 16 }}>Formato del reporte
              <select value={plantilla?.id ?? ''} onChange={(e) => setPlantillaId(e.target.value)}>{db.plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>
            </label>
            {plantilla && <Reporte cliente={comoCliente} anuncios={anuncios} plantilla={plantilla} periodo={nombrePeriodo(periodo)} detalles={detalles} agencia={db.config.agencia} actualizado={sync.find((s) => s.periodo === periodo)?.at} />}
          </>
        ) : (
          <Recomendaciones anuncios={anuncios} detalles={detalles} periodo={periodo} />
        )}
      </div>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="contenido muted">Cargando…</div>}><Ver /></Suspense>;
}
