'use client';
import { useEffect, useState } from 'react';
import { useDatos } from '@/lib/store';
import type { Pagina } from '@/lib/tipos';
import Equipo from '@/components/Equipo';

export default function Configuracion() {
  const { db, listo, guardarConfig } = useDatos();
  const [c, setC] = useState(db.config);
  const [paginas, setPaginas] = useState<Pagina[]>(db.paginas);
  const [estado, setEstado] = useState('');

  useEffect(() => { if (listo) { setC(db.config); setPaginas(db.paginas); } }, [listo, db.config, db.paginas]);

  async function guardar() {
    setEstado('Guardando…');
    try { await guardarConfig({ agencia: c.agencia, colorMarca: c.colorMarca, convencionNombres: c.convencionNombres }, paginas); setEstado('Guardado ✓'); }
    catch (e) { setEstado(e instanceof Error ? e.message : 'No se pudo guardar'); }
    setTimeout(() => setEstado(''), 2500);
  }

  return (
    <>
      <div className="barra"><h1>Configuración</h1>
        <div className="acciones">{estado && <span className="small muted">{estado}</span>}<button className="btn btn-p" onClick={guardar}>Guardar</button></div>
      </div>
      <div className="contenido">
        <Equipo />

        <section className="card">
          <h2>Agencia</h2>
          <div className="form" style={{ marginTop: 12 }}>
            <label className="campo">Nombre (sale en los reportes)<input value={c.agencia} onChange={(e) => setC({ ...c, agencia: e.target.value })} /></label>
            <label className="campo">Color de marca<input type="color" value={c.colorMarca} onChange={(e) => setC({ ...c, colorMarca: e.target.value })} style={{ height: 38, padding: 4 }} /></label>
          </div>
          <p className="ayuda">Los datos se actualizan solos cada día a las 3:00 a. m. (hora de CDMX) y cuando presionas “Actualizar ahora”.</p>
        </section>

        <section className="card">
          <h2>Convención de nombres</h2>
          <p className="ayuda" style={{ marginTop: 0 }}>Cómo debe nombrar tu equipo cada anuncio para que se asigne solo al cliente correcto.</p>
          <label className="campo" style={{ marginTop: 10 }}>Formato<input value={c.convencionNombres} onChange={(e) => setC({ ...c, convencionNombres: e.target.value })} /></label>
          <p className="ayuda">Ejemplo: <code>KH_CY_MAÑANERA-ECONO_4-NOV-30-NOV_RAICESHIDALGO</code> → cliente <b>KH</b>. Si alguien renombra un anuncio, la asignación fija por ID lo protege.</p>
        </section>

        <section className="card">
          <h2>Páginas de Facebook</h2>
          <p className="ayuda" style={{ marginTop: 0 }}>Páginas detectadas en tus anuncios. {db.config.metaConectado ? 'Los nombres se leen de Meta; puedes corregirlos.' : 'Ponles nombre para usarlas en las reglas "La página de Facebook es…" y en los reportes.'}</p>
          {paginas.length > 0 && <div className="acciones" style={{ margin: '8px 0' }}><button className="btn btn-p btn-sm" onClick={guardar}>Guardar nombres de páginas</button>{estado && <span className="small muted">{estado}</span>}</div>}
          {paginas.length === 0 ? <p className="muted small">Aparecerán después de la primera actualización.</p> : (
            <div className="tw" style={{ marginTop: 10 }}>
              <table>
                <thead><tr><th className="l">ID de página</th><th className="l">Nombre</th></tr></thead>
                <tbody>{paginas.map((p) => (
                  <tr key={p.id}><td className="l"><a href={`https://www.facebook.com/${p.id}`} target="_blank" rel="noopener noreferrer">{p.id}</a></td>
                    <td className="l"><input className="inp" value={p.nombre} placeholder="Ej. Raíces de Hidalgo" onChange={(e) => setPaginas(paginas.map((x) => (x.id === p.id ? { ...x, nombre: e.target.value } : x)))} aria-label={`Nombre de la página ${p.id}`} /></td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <h2>Conexiones</h2>
          <div className="grid2" style={{ marginTop: 12 }}>
            <div className="rec">
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>Windsor.ai</b>{c.windsorConectado ? <span className="tag ok">Conectado</span> : <span className="tag warn">Falta WINDSOR_API_KEY</span>}</div>
              <p className="ayuda">Resultados de anuncios, desglose por edad y sexo, video y calidad. La llave vive en Vercel, nunca en esta pantalla.</p>
            </div>
            <div className="rec">
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>API de Meta</b>{c.metaConectado ? <span className="tag ok">Conectado</span> : <span className="tag">Opcional · no conectado</span>}</div>
              <p className="ayuda">Lee el límite de gasto diario, presupuestos activos, gasto de hoy y nombres de páginas. Se activa poniendo META_ACCESS_TOKEN en Vercel (token de un usuario del sistema con permiso ads_read).</p>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
