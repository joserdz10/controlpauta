'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api, cuando, useConexionMeta } from '@/components/pautas';
import { useDatos } from '@/lib/store';
import type { Pagina } from '@/lib/tipos';
import Equipo from '@/components/Equipo';

const MENSAJES_META: Record<string, [string, string]> = {
  ok: ['ok', 'Meta quedó conectado.'],
  cancelado: ['warn', 'Cancelaste el inicio de sesión con Facebook.'],
  'estado-invalido': ['bad', 'La conexión expiró o se abrió en otra pestaña. Inténtalo de nuevo.'],
  'sin-codigo': ['bad', 'Facebook no devolvió el código. Inténtalo de nuevo.'],
  'sin-app': ['bad', 'Faltan META_APP_ID y META_APP_SECRET en Vercel (ver README).'],
  error: ['bad', 'No se pudo completar la conexión con Meta. Revisa que la URI de redireccionamiento esté registrada en la app de Meta.'],
};

function ConexionMetaCard() {
  const params = useSearchParams();
  const [c, setC] = useConexionMeta();
  const [msg, setMsg] = useState('');
  const r = MENSAJES_META[params.get('meta') ?? ''];
  async function desconectar() {
    if (!window.confirm('Se borrará el token guardado. La plataforma dejará de leer topes y de poder publicar hasta que alguien vuelva a conectar. ¿Continuar?')) return;
    try { setC((await api<{ conexion: NonNullable<typeof c> }>('/api/admin/meta', { method: 'DELETE' })).conexion); } catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudo'); }
  }
  const faltan = c?.origen === 'conectado' ? ['ads_management', 'ads_read'].filter((x) => !c.permisos.includes(x)) : [];
  return (
    <div className="rec" style={{ marginTop: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>API de Meta</b>
        {!c ? <span className="tag">…</span> : c.origen ? <span className={`tag ${c.diasRestantes != null && c.diasRestantes < 10 ? 'warn' : 'ok'}`}>Conectado</span> : <span className="tag warn">No conectado</span>}</div>
      {r && <p className="small" style={{ color: `var(--${r[0]})` }}>{r[1]}</p>}
      {c?.origen === 'variable' && <p className="ayuda">Usando el token de la variable META_ACCESS_TOKEN de Vercel.</p>}
      {c?.origen === 'conectado' && <p className="ayuda">Conectado como <b>{c.nombre}</b> (por {c.conectadoPor ?? '—'}, {cuando(c.conectado)}). {c.expira ? <>Vence el {cuando(c.expira)} ({c.diasRestantes} días): reconéctalo antes.</> : null}
        {faltan.length > 0 && <span style={{ color: 'var(--bad)' }}> Faltan permisos: {faltan.join(', ')}. Reconecta y acéptalos.</span>}</p>}
      <p className="ayuda">Sirve para leer topes, presupuestos y gasto de hoy, y para crear pautas. Como no hay usuario del sistema, se usa el acceso de la persona que conecta: debe tener rol de anunciante en las cuentas publicitarias, permiso de anuncios en las páginas y, para anuncios políticos, su autorización de Meta vigente.</p>
      {c?.origen !== 'variable' && (
        <div className="acciones">
          <a className="btn btn-p btn-sm" href="/api/meta/conectar">{c?.origen ? 'Reconectar' : 'Conectar con Facebook'}</a>
          {c?.origen === 'conectado' && <button className="btn btn-sm btn-peligro" onClick={desconectar}>Desconectar</button>}
          {c && !c.appConfigurada && <span className="small" style={{ color: 'var(--bad)' }}>Faltan META_APP_ID y META_APP_SECRET en Vercel.</span>}
        </div>
      )}
      {msg && <p className="small" style={{ color: 'var(--bad)' }}>{msg}</p>}
    </div>
  );
}

export default function Configuracion() {
  const { db, listo, guardarConfig } = useDatos();
  const [c, setC] = useState(db.config);
  const [paginas, setPaginas] = useState<Pagina[]>(db.paginas);
  const [estado, setEstado] = useState('');

  useEffect(() => { if (listo) { setC(db.config); setPaginas(db.paginas); } }, [listo, db.config, db.paginas]);

  async function guardar() {
    setEstado('Guardando…');
    try { await guardarConfig({ agencia: c.agencia, colorMarca: c.colorMarca, convencionNombres: c.convencionNombres, aprobarPropias: !!c.aprobarPropias }, paginas); setEstado('Guardado ✓'); }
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
          <h2>Aprobación de pautas</h2>
          <p className="ayuda" style={{ marginTop: 0 }}>Por seguridad, quien crea una pauta no puede aprobarla ni activarla: lo hace otra persona del equipo. Si trabajas solo, puedes permitirlo (queda registrado en la bitácora quién hizo cada paso).</p>
          <label className="check" style={{ marginTop: 8 }}><input type="checkbox" checked={!!c.aprobarPropias} onChange={(e) => setC({ ...c, aprobarPropias: e.target.checked })} /> Permitir que quien crea una pauta también la apruebe y la active</label>
          <p className="ayuda">Recuerda dar clic en <b>Guardar</b> arriba.</p>
        </section>

        <section className="card">
          <h2>Conexiones</h2>
          <div className="grid2" style={{ marginTop: 12 }}>
            <div className="rec">
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>Windsor.ai</b>{c.windsorConectado ? <span className="tag ok">Conectado</span> : <span className="tag warn">Falta WINDSOR_API_KEY</span>}</div>
              <p className="ayuda">Resultados de anuncios, desglose por edad y sexo, video y calidad. La llave vive en Vercel, nunca en esta pantalla.</p>
            </div>
            <Suspense fallback={<div className="rec">…</div>}><ConexionMetaCard /></Suspense>
          </div>
        </section>
      </div>
    </>
  );
}
