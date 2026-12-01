'use client';
import { useState } from 'react';
import { useDatos } from '@/lib/store';

export default function Configuracion() {
  const { db, guardarConfig, reiniciarDemo } = useDatos();
  const [c, setC] = useState(db.config);
  const [ok, setOk] = useState(false);

  return (
    <>
      <div className="barra"><h1>Configuración</h1>
        <div className="acciones"><button className="btn btn-p" onClick={() => { guardarConfig(c); setOk(true); setTimeout(() => setOk(false), 2000); }}>{ok ? 'Guardado ✓' : 'Guardar'}</button></div>
      </div>
      <div className="contenido">
        <section className="card">
          <h2>Agencia</h2>
          <div className="form" style={{ marginTop: 12 }}>
            <label className="campo">Nombre<input value={c.agencia} onChange={(e) => setC({ ...c, agencia: e.target.value })} /></label>
            <label className="campo">Color de marca<input type="color" value={c.colorMarca} onChange={(e) => setC({ ...c, colorMarca: e.target.value })} style={{ height: 38, padding: 4 }} /></label>
            <label className="campo">Hora de actualización diaria<input type="time" value={c.sincronizacionHora} onChange={(e) => setC({ ...c, sincronizacionHora: e.target.value })} /></label>
          </div>
        </section>

        <section className="card">
          <h2>Convención de nombres</h2>
          <p className="ayuda" style={{ marginTop: 0 }}>Cómo debe nombrar tu equipo cada anuncio para que se asigne solo al cliente correcto. Se mostrará como recordatorio.</p>
          <label className="campo" style={{ marginTop: 10 }}>Formato<input value={c.convencionNombres} onChange={(e) => setC({ ...c, convencionNombres: e.target.value })} /></label>
          <p className="ayuda">Ejemplo: <code>KH_CY_MAÑANERA-ECONO_4-NOV-30-NOV_RAICESHIDALGO</code> → cliente <b>KH</b>. Evita renombrar anuncios ya publicados; si pasa, la asignación fija por ID lo protege.</p>
        </section>

        <section className="card">
          <h2>Conexiones</h2>
          <div className="grid2" style={{ marginTop: 12 }}>
            <div className="rec">
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>Windsor.ai</b>{c.windsorConectado ? <span className="tag ok">Conectado</span> : <span className="tag warn">Pendiente</span>}</div>
              <p className="ayuda">Resultados de los anuncios, desglose por edad y sexo, video y calidad. La API key se guarda en el servidor, nunca aquí.</p>
            </div>
            <div className="rec">
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>API de Meta</b>{c.metaConectado ? <span className="tag ok">Conectado</span> : <span className="tag warn">Pendiente</span>}</div>
              <p className="ayuda">Para leer el límite de gasto diario de cada cuenta y los presupuestos activos. Pasos: Business Manager → Usuarios del sistema → Agregar → asignar las 6 cuentas con permiso de ver rendimiento → Generar token con <code>ads_read</code>.</p>
            </div>
          </div>
        </section>

        <section className="card">
          <h2>Demo</h2>
          <p className="ayuda" style={{ marginTop: 0 }}>Borra todo lo que capturaste en este navegador y vuelve a los datos de ejemplo.</p>
          <button className="btn btn-peligro" style={{ marginTop: 8 }} onClick={() => { if (window.confirm('¿Borrar lo capturado y volver a los datos de ejemplo?')) { reiniciarDemo(); setC(db.config); } }}>Reiniciar demo</button>
        </section>
      </div>
    </>
  );
}
