'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDatos } from '@/lib/store';
import { fmt } from '@/lib/logica';
import {
  BOTONES, EDITABLES, ESTADOS, OBJETIVOS, anuncioMeta, campanaMeta, categoriaAutorizacion, checklist, conjuntoMeta, diarioPauta, diasPauta, totalPauta, validarSpec,
} from '@/lib/pauta';
import { api, AvisoMeta, cuando, EstadoTag, fechaCorta, useConexionMeta, type PautaCliente } from '@/components/pautas';

interface Evento { at: string; usuario: string; accion: string; nota: string }
interface Detalle { pauta: PautaCliente; eventos: Evento[]; cupo: { cabe: boolean; mensaje: string } | null; yo: string }

const FORMATO: Record<string, string> = { MOBILE_FEED_STANDARD: 'Facebook · Feed', INSTAGRAM_STANDARD: 'Instagram · Feed', INSTAGRAM_REELS: 'Instagram · Reels' };

function Fila({ k, children }: { k: string; children: React.ReactNode }) {
  return <tr><td className="l muted" style={{ width: 190 }}>{k}</td><td className="l">{children}</td></tr>;
}

function Ver() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get('id') ?? '';
  const { db, listo } = useDatos();
  const [conexion] = useConexionMeta();
  const [d, setD] = useState<Detalle | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [nota, setNota] = useState('');
  const [forzar, setForzar] = useState(false);
  const [vistas, setVistas] = useState<{ formato: string; src: string }[] | null>(null);
  const [verJson, setVerJson] = useState(false);

  const cargar = useCallback(async () => {
    try { setD(await api<Detalle>(`/api/admin/pautas?id=${encodeURIComponent(id)}`)); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar'); }
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);

  async function accion(a: string, confirmar?: string, notaDirecta?: string) {
    if (confirmar && !window.confirm(confirmar)) return;
    setOcupado(a); setMsg('');
    try {
      const r = await api<{ id: string; aviso?: string }>('/api/admin/pautas', { method: 'POST', body: JSON.stringify({ id, accion: a, nota: notaDirecta ?? nota, checks, forzar }) });
      if (a === 'duplicar') { router.push(`/admin/pautas/editar?id=${r.id}`); return; }
      setNota(''); setForzar(false); setChecks({});
      if (r.aviso) setMsg(r.aviso);
      await cargar();
      if (a === 'publicar') cargarVistas();
    } catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudo'); await cargar(); } finally { setOcupado(''); }
  }
  async function cargarVistas() {
    setVistas(null);
    try { setVistas((await api<{ vistas: { formato: string; src: string }[] }>(`/api/admin/pautas?id=${encodeURIComponent(id)}&vista=1`)).vistas); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudo cargar la vista previa'); setVistas([]); }
  }
  useEffect(() => { if (d?.pauta.meta.anuncioId && vistas === null) cargarVistas(); }, [d?.pauta.meta.anuncioId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!listo || (!d && !error)) return <div className="contenido muted">Cargando…</div>;
  if (!d) return <div className="contenido">{error} <Link href="/admin/pautas">Volver</Link></div>;

  const { pauta: p, eventos, cupo, yo } = d;
  const s = p.spec;
  const cliente = db.clientes.find((c) => c.id === s.clienteId);
  const cuenta = db.cuentas.find((c) => c.id === s.cuentaId);
  const propia = p.creadoPor === yo && !db.config.aprobarPropias;
  const lista = checklist(s);
  const todosChecks = lista.every((c) => checks[c.id]);
  const errores = validarSpec(s);
  const g = s.segmentacion, c = s.creativo;
  const ocupadoEn = (a: string) => ocupado === a;
  const cat = categoriaAutorizacion(s);
  const rev = p.meta.revision;

  const bloqueForzar = (verbo: string) => cupo && !cupo.cabe && (
    <label className="check" style={{ marginTop: 8, color: 'var(--bad)' }}><input type="checkbox" checked={forzar} onChange={(e) => setForzar(e.target.checked)} /> {verbo} aunque no quepa en el tope (explica por qué en la nota)</label>
  );

  return (
    <>
      <div className="barra">
        <div>
          <Link href="/admin/pautas" className="small">← Pautas</Link>
          <h1>{s.nombre || '(sin nombre)'}</h1>
          <span className="muted small">{cliente?.nombre ?? 'Sin cliente'} · {cuenta?.nombre ?? s.cuentaId} · versión {p.version} · creada por {p.creadoPorNombre || '—'} el {cuando(p.creado)}</span>
        </div>
        <div className="acciones">
          <EstadoTag e={p.estado} />
          {s.politico && <span className="tag warn">Política · {s.pais}</span>}
          {EDITABLES.includes(p.estado) && <Link className="btn" href={`/admin/pautas/editar?id=${p.id}`}>Editar</Link>}
          <button className="btn" onClick={() => accion('duplicar')} disabled={!!ocupado}>Duplicar</button>
        </div>
      </div>
      <AvisoMeta c={conexion} />
      {msg && <div className="aviso warn">{msg}</div>}
      <div className="contenido">

        {/* Siguiente paso según el estado */}
        <section className="card" style={{ borderColor: 'var(--brand)' }}>
          <h2>{ESTADOS[p.estado].texto}</h2>
          <p className="ayuda" style={{ marginTop: 0 }}>{ESTADOS[p.estado].ayuda}</p>

          {(p.estado === 'borrador' || p.estado === 'cambios') && (
            <>
              {errores.length > 0 && <ul className="small" style={{ color: 'var(--warn)' }}>{errores.map((x) => <li key={x}>{x}</li>)}</ul>}
              <div className="acciones">
                <Link className="btn" href={`/admin/pautas/editar?id=${p.id}`}>Editar</Link>
                <button className="btn btn-p" disabled={!!ocupado || errores.length > 0} onClick={() => accion('enviar')}>{ocupadoEn('enviar') ? 'Enviando…' : 'Enviar a revisión'}</button>
                <button className="btn btn-peligro" disabled={!!ocupado} onClick={() => accion('cancelar', '¿Cancelar esta pauta?')}>Cancelar pauta</button>
              </div>
            </>
          )}

          {p.estado === 'en_revision' && (
            <>
              {propia ? (
                <p className="small" style={{ color: 'var(--warn)' }}>Tú creaste esta pauta: otra persona del equipo debe aprobarla. (Si trabajas solo, permítelo en Configuración.)</p>
              ) : (
                <>
                  <div style={{ display: 'grid', gap: 8, margin: '8px 0' }}>
                    {lista.map((x) => <label key={x.id} className="check" style={{ alignItems: 'flex-start' }}><input type="checkbox" checked={!!checks[x.id]} onChange={(e) => setChecks({ ...checks, [x.id]: e.target.checked })} style={{ marginTop: 3 }} /> {x.texto}</label>)}
                  </div>
                  {bloqueForzar('Aprobar')}
                </>
              )}
              <label className="campo" style={{ marginTop: 10 }}>Nota (obligatoria si pides cambios)<textarea value={nota} onChange={(e) => setNota(e.target.value)} /></label>
              <div className="acciones" style={{ marginTop: 10 }}>
                {!propia && <button className="btn btn-p" disabled={!!ocupado || !todosChecks || (cupo != null && !cupo.cabe && !(forzar && nota.trim()))} onClick={() => accion('aprobar')}>{ocupadoEn('aprobar') ? 'Aprobando…' : 'Aprobar'}</button>}
                <button className="btn" disabled={!!ocupado || !nota.trim()} onClick={() => accion('pedir_cambios')}>Pedir cambios</button>
              </div>
            </>
          )}

          {p.estado === 'aprobada' && (
            <>
              <p className="small">Aprobada por <b>{p.aprobadoPorNombre}</b> el {cuando(p.aprobado)}. Al crearla en Meta, la campaña queda <b>en pausa</b>: Meta revisa el anuncio, tú ves la vista previa y nada gasta hasta que alguien la active.</p>
              <div className="acciones">
                <button className="btn btn-p" disabled={!!ocupado || !conexion?.origen} onClick={() => accion('publicar')}>{ocupadoEn('publicar') ? 'Creando en Meta… (puede tardar con video)' : 'Crear en Meta (en pausa)'}</button>
                <button className="btn" disabled={!!ocupado} onClick={() => { const n = window.prompt('¿Qué hay que cambiar?'); if (n?.trim()) accion('pedir_cambios', undefined, n); }}>Pedir cambios</button>
                <button className="btn btn-peligro" disabled={!!ocupado} onClick={() => accion('cancelar', '¿Cancelar esta pauta?')}>Cancelar</button>
              </div>
            </>
          )}

          {(p.estado === 'error' || p.estado === 'publicando') && (
            <>
              {p.error && <p className="small" style={{ color: 'var(--bad)', whiteSpace: 'pre-wrap' }}>{p.error}</p>}
              <p className="small muted">Lo que ya se creó en Meta se reutiliza al reintentar. Si el problema está en la pauta (texto, segmentación, página), “Reabrir para corregir” borra lo creado —nunca se activó— y la regresa a borrador para aprobarla de nuevo.</p>
              <div className="acciones">
                <button className="btn btn-p" disabled={!!ocupado || !p.vigente} onClick={() => accion('publicar')}>{ocupadoEn('publicar') ? 'Reintentando…' : 'Reintentar en Meta'}</button>
                <button className="btn" disabled={!!ocupado} onClick={() => accion('reabrir', 'Se borrará de Meta lo que se haya creado (en pausa) y la pauta regresará a borrador. ¿Continuar?')}>Reabrir para corregir</button>
                <button className="btn btn-peligro" disabled={!!ocupado} onClick={() => accion('cancelar', 'Se borrará de Meta lo creado y se cancelará la pauta. ¿Continuar?')}>Cancelar</button>
              </div>
            </>
          )}

          {(p.estado === 'en_pausa' || p.estado === 'activa') && (
            <>
              <table style={{ margin: '6px 0 10px' }}><tbody>
                <Fila k="En Meta">Campaña {p.meta.campanaId} · conjunto {p.meta.conjuntoId} · anuncio {p.meta.anuncioId}{' '}
                  <a href={`https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${s.cuentaId}&selected_campaign_ids=${p.meta.campanaId}`} target="_blank" rel="noopener noreferrer">Abrir en Ads Manager ↗</a></Fila>
                <Fila k="Revisión de Meta">{rev ? <>Anuncio: <b>{rev.anuncio || '—'}</b> · Campaña: <b>{rev.campana || '—'}</b> <span className="muted small">({cuando(rev.at)})</span>{rev.avisos.length > 0 && <ul className="small" style={{ color: 'var(--bad)', margin: '4px 0 0' }}>{rev.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}</> : 'Sin consultar'}
                  {' '}<button className="btn btn-sm" disabled={!!ocupado} onClick={() => accion('estado_meta')}>{ocupadoEn('estado_meta') ? 'Consultando…' : 'Actualizar'}</button></Fila>
                {p.activado && <Fila k="Activada">por {p.activadoPorNombre} el {cuando(p.activado)}</Fila>}
              </tbody></table>
              {rev?.anuncio === 'PENDING_REVIEW' && <p className="small muted">Meta todavía está revisando el anuncio. Puedes activar la campaña ya; empezará a entregar cuando Meta lo apruebe.</p>}
              {rev?.anuncio === 'DISAPPROVED' && <p className="small" style={{ color: 'var(--bad)' }}>Meta rechazó el anuncio. Revisa los motivos, usa “Reabrir para corregir” y vuelve a pasar por aprobación.</p>}
              {p.estado === 'en_pausa' && (
                <>
                  {propia ? <p className="small" style={{ color: 'var(--warn)' }}>Tú creaste esta pauta: activarla (empezar a gastar) le toca a otra persona del equipo.</p> : <>
                    {cupo && <p className="small" style={{ color: cupo.cabe ? 'var(--ok)' : 'var(--bad)' }}>{cupo.mensaje} (al activar se vuelve a leer de Meta)</p>}
                    {bloqueForzar('Activar')}
                    {cupo && !cupo.cabe && <label className="campo" style={{ marginTop: 8 }}>Nota<textarea value={nota} onChange={(e) => setNota(e.target.value)} /></label>}
                  </>}
                  <div className="acciones" style={{ marginTop: 10 }}>
                    {!propia && <button className="btn btn-p" disabled={!!ocupado || (cupo != null && !cupo.cabe && !(forzar && nota.trim()))}
                      onClick={() => accion('activar', `Se encenderá la campaña en Meta y empezará a gastar hasta ${fmt(totalPauta(s), 0)} (${fmt(diarioPauta(s), 0)} al día) entre ${fechaCorta(s.inicio)} y ${fechaCorta(s.fin)}. ¿Activar?`)}>
                      {ocupadoEn('activar') ? 'Activando…' : 'Activar (empieza a gastar)'}</button>}
                    <button className="btn" disabled={!!ocupado} onClick={() => accion('reabrir', 'Se borrará de Meta la campaña (en pausa) y la pauta regresará a borrador. ¿Continuar?')}>Reabrir para corregir</button>
                    <button className="btn btn-peligro" disabled={!!ocupado} onClick={() => accion('cancelar', 'Se borrará la campaña de Meta y se cancelará la pauta. ¿Continuar?')}>Cancelar y borrar de Meta</button>
                  </div>
                </>
              )}
              {p.estado === 'activa' && <div className="acciones"><button className="btn" disabled={!!ocupado} onClick={() => accion('pausar', '¿Pausar la campaña en Meta?')}>{ocupadoEn('pausar') ? 'Pausando…' : 'Pausar campaña'}</button></div>}
            </>
          )}
        </section>

        {p.meta.anuncioId && (
          <section className="card">
            <div className="card-h"><h2>Vista previa de Meta</h2><button className="btn btn-sm" onClick={cargarVistas}>Recargar</button></div>
            {vistas === null ? <p className="muted small">Cargando…</p> : vistas.length === 0 ? <p className="muted small">Meta no devolvió vista previa todavía.</p> : (
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                {vistas.map((v) => (
                  <div key={v.formato}><div className="small muted" style={{ marginBottom: 4 }}>{FORMATO[v.formato] ?? v.formato}</div>
                    <iframe src={v.src} title={FORMATO[v.formato] ?? v.formato} width={340} height={620} style={{ border: '1px solid var(--line)', borderRadius: 8, background: '#fff' }} sandbox="allow-scripts allow-same-origin allow-popups" /></div>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="card">
          <h2>Resumen</h2>
          <div className="tw" style={{ marginTop: 8 }}><table><tbody>
            <Fila k="Cliente">{cliente?.nombre ?? '—'}</Fila>
            <Fila k="Cuenta publicitaria">{cuenta?.nombre ?? '—'} <span className="muted small">act_{s.cuentaId}</span></Fila>
            <Fila k="Espacio en el tope">{cupo ? <span style={{ color: cupo.cabe ? 'var(--ok)' : 'var(--bad)' }}>{cupo.mensaje}</span> : '—'}</Fila>
            <Fila k="Página">{s.paginaNombre || s.paginaId || '—'}{s.instagramId ? ' · con Instagram' : ''}</Fila>
            <Fila k="Objetivo">{OBJETIVOS[s.objetivo].texto} <span className="muted small">({OBJETIVOS[s.objetivo].objetivoMeta} · {OBJETIVOS[s.objetivo].optimizacion})</span></Fila>
            <Fila k="Presupuesto"><b>{fmt(totalPauta(s), 0)}</b> en total · {fmt(diarioPauta(s), 0)} al día · {diasPauta(s)} días ({s.presupuestoTipo === 'diario' ? 'presupuesto diario' : 'presupuesto total'})</Fila>
            <Fila k="Fechas">{fechaCorta(s.inicio)} → {fechaCorta(s.fin)} (hora CDMX)</Fila>
            <Fila k="Política">{s.politico ? <>Sí · <b>Pagado por {s.pagadoPor}</b> · {s.pais} · {cat}</> : 'No'}</Fila>
            <Fila k="Segmentación">
              {g.edadMin}–{g.edadMax === 65 ? '65+' : g.edadMax} años · {g.generos} · {g.lugares.map((l) => l.nombre).join(', ') || '—'}
              {g.intereses.length > 0 && <div className="small">Intereses: {g.intereses.map((i) => i.nombre).join(', ')}</div>}
              <div className="small muted">{g.plataformas.length ? g.plataformas.join(' y ') : 'Facebook e Instagram'} · ubicaciones automáticas · sin ampliación de público de Meta</div>
            </Fila>
            <Fila k="Creativo">
              {c.tipo === 'publicacion' ? <>Publicación existente: <a href={`https://www.facebook.com/${c.publicacionId}`} target="_blank" rel="noopener noreferrer">{c.publicacionId} ↗</a></> : <>
                {c.tipo === 'imagen' && c.archivoId && <img src={`/api/admin/pautas/archivo?id=${c.archivoId}`} alt="Imagen del anuncio" style={{ maxWidth: 260, borderRadius: 8, border: '1px solid var(--line)', display: 'block', marginBottom: 8 }} />}
                {c.tipo === 'video' && <div className="small">Video: <a href={c.videoUrl} target="_blank" rel="noopener noreferrer">{c.videoUrl}</a></div>}
                <div style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{c.texto}</div>
                {(c.titulo || c.descripcion) && <div className="small" style={{ marginTop: 6 }}><b>{c.titulo}</b>{c.descripcion ? ` — ${c.descripcion}` : ''}</div>}
                {c.enlace && <div className="small">Enlace: <a href={c.enlace} target="_blank" rel="noopener noreferrer">{c.enlace}</a> · botón {BOTONES[c.boton]}</div>}
              </>}
            </Fila>
            {s.notas && <Fila k="Notas"><span style={{ whiteSpace: 'pre-wrap' }}>{s.notas}</span></Fila>}
            {p.aprobado && <Fila k="Aprobación">{p.aprobadoPorNombre} · {cuando(p.aprobado)} {p.vigente ? <span className="tag ok">vigente</span> : <span className="tag bad">ya no corresponde</span>}</Fila>}
          </tbody></table></div>
          <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => setVerJson(!verJson)}>{verJson ? 'Ocultar' : 'Ver'} lo que se manda a Meta</button>
          {verJson && (
            <pre className="small" style={{ overflow: 'auto', background: 'var(--panel-2)', padding: 12, borderRadius: 8, maxHeight: 420 }}>
              {JSON.stringify({ campana: campanaMeta(s), conjunto: conjuntoMeta(s, '<campaña>'), anuncio: anuncioMeta(s, '<conjunto>', '<creativo>') }, null, 2)}
            </pre>
          )}
        </section>

        <section className="card">
          <h2>Bitácora</h2>
          <div className="tw" style={{ marginTop: 8 }}><table><tbody>
            {eventos.map((e, i) => <tr key={i}><td className="l small muted" style={{ width: 150 }}>{cuando(e.at)}</td><td className="l"><b>{e.usuario}</b> · {e.accion}{e.nota && <div className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{e.nota}</div>}</td></tr>)}
          </tbody></table></div>
        </section>
      </div>
    </>
  );
}

export default function Pagina() {
  return <Suspense fallback={<div className="contenido muted">Cargando…</div>}><Ver /></Suspense>;
}
