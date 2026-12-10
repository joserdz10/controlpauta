'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDatos } from '@/lib/store';
import { fmt, recomendarCuentas } from '@/lib/logica';
import { Medidor } from '@/components/ui';
import {
  BOTONES, EDITABLES, OBJETIVOS, diarioPauta, diasPauta, specVacia, totalPauta, validarSpec,
  type Interes, type Lugar, type ObjetivoPauta, type PautaSpec,
} from '@/lib/pauta';
import { api, AvisoMeta, useConexionMeta, type PautaCliente } from '@/components/pautas';

type Pagina = { id: string; nombre: string; instagram: { id: string; username?: string } | null };

function Buscador<T>({ tipo, placeholder, onElegir, etiqueta }: { tipo: 'lugares' | 'intereses'; placeholder: string; onElegir: (x: T) => void; etiqueta: (x: T) => string }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<T[]>([]);
  const [msg, setMsg] = useState('');
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(t.current);
    if (q.trim().length < 2) { setRes([]); return; }
    t.current = setTimeout(() => {
      api<{ resultados: T[] }>(`/api/admin/meta?buscar=${tipo}&q=${encodeURIComponent(q)}`)
        .then((r) => { setRes(r.resultados); setMsg(r.resultados.length ? '' : 'Sin resultados'); })
        .catch((e) => setMsg(e.message));
    }, 350);
  }, [q, tipo]);
  return (
    <div style={{ position: 'relative' }}>
      <input className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {(res.length > 0 || msg) && q.length >= 2 && (
        <div className="card" style={{ position: 'absolute', zIndex: 10, left: 0, right: 0, marginTop: 4, padding: 6, maxHeight: 260, overflow: 'auto' }}>
          {msg && <div className="small muted" style={{ padding: 6 }}>{msg}</div>}
          {res.map((x, i) => (
            <button key={i} className="btn btn-sm" style={{ display: 'block', width: '100%', textAlign: 'left', border: 0, whiteSpace: 'normal' }} onClick={() => { onElegir(x); setQ(''); setRes([]); }}>{etiqueta(x)}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function Editor() {
  const params = useSearchParams();
  const router = useRouter();
  const { db, listo } = useDatos();
  const [conexion] = useConexionMeta();
  const [id, setId] = useState<string | null>(params.get('id'));
  const [s, setS] = useState<PautaSpec>(() => specVacia());
  const [cargada, setCargada] = useState(!params.get('id'));
  const [paginas, setPaginas] = useState<Pagina[] | null>(null);
  const [errPaginas, setErrPaginas] = useState('');
  const [estado, setEstado] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [subiendo, setSubiendo] = useState(false);

  const set = (p: Partial<PautaSpec>) => setS((x) => ({ ...x, ...p }));
  const setSeg = (p: Partial<PautaSpec['segmentacion']>) => setS((x) => ({ ...x, segmentacion: { ...x.segmentacion, ...p } }));
  const setCre = (p: Partial<PautaSpec['creativo']>) => setS((x) => ({ ...x, creativo: { ...x.creativo, ...p } }));

  // Cargar una pauta existente
  useEffect(() => {
    const pid = params.get('id');
    if (!pid) return;
    api<{ pauta: PautaCliente }>(`/api/admin/pautas?id=${encodeURIComponent(pid)}`).then((r) => {
      if (!EDITABLES.includes(r.pauta.estado)) { router.replace(`/admin/pautas/ver?id=${pid}`); return; }
      setS(r.pauta.spec); setCargada(true);
      if (r.pauta.estado === 'aprobada' || r.pauta.estado === 'en_revision') setEstado('Ojo: si cambias algo, la pauta regresa a borrador y hay que aprobarla otra vez.');
    }).catch((e) => setEstado(e.message));
  }, [params, router]);

  // Pauta nueva: cliente por defecto y datos de su última pauta (página, "Pagado por")
  useEffect(() => {
    if (id || !listo || s.clienteId) return;
    const c = params.get('cliente') ?? db.clientes.find((x) => x.activo)?.id ?? '';
    if (c) elegirCliente(c);
  }, [listo]); // eslint-disable-line react-hooks/exhaustive-deps

  function elegirCliente(clienteId: string) {
    set({ clienteId });
    if (id || !clienteId) return;
    api<{ ultimos: Partial<PautaSpec> | null }>(`/api/admin/pautas?ultimos=${encodeURIComponent(clienteId)}`).then((r) => {
      if (r.ultimos) setS((x) => ({ ...x, clienteId, ...Object.fromEntries(Object.entries(r.ultimos!).filter(([, v]) => v !== undefined && v !== '')) }));
    }).catch(() => {});
  }

  // Páginas con las que puede anunciar la cuenta elegida
  useEffect(() => {
    setPaginas(null); setErrPaginas('');
    if (!s.cuentaId || !conexion?.origen) return;
    api<{ paginas: Pagina[] }>(`/api/admin/meta?buscar=paginas&cuenta=${s.cuentaId}`).then((r) => setPaginas(r.paginas)).catch((e) => setErrPaginas(e.message));
  }, [s.cuentaId, conexion?.origen]);

  const cliente = db.clientes.find((c) => c.id === s.clienteId);
  const diario = diarioPauta(s);
  const recs = useMemo(() => {
    if (!s.clienteId) return [];
    return recomendarCuentas(db, { clienteId: s.clienteId, presupuesto: diario, tipo: 'diario', inicio: s.inicio.slice(0, 10), fin: s.fin.slice(0, 10), objetivo: OBJETIVOS[s.objetivo].etiquetaPlanificador });
  }, [db, s.clienteId, diario, s.inicio, s.fin, s.objetivo]);
  const elegida = recs.find((r) => r.cuenta.id === s.cuentaId);
  const errores = validarSpec(s);

  function sugerirNombre() {
    const corto = (f: string) => new Date(`${f.slice(0, 10)}T12:00:00-06:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace(/\.| /g, '').toUpperCase();
    const pref = (cliente?.reglas.find((r) => r.tipo === 'prefijo')?.valor || cliente?.nombre || 'CLIENTE').toUpperCase().replace(/\s+/g, '').replace(/_+$/, '');
    const obj = { alcance: 'ALC', thruplay: 'TP', interaccion: 'INT', trafico: 'TRF' }[s.objetivo];
    set({ nombre: `${pref}_${obj}_${corto(s.inicio)}-${corto(s.fin)}${s.paginaNombre ? `_${s.paginaNombre.toUpperCase().replace(/[^A-Z0-9ÑÁÉÍÓÚ]/g, '')}` : ''}` });
  }

  async function subir(f: File) {
    setSubiendo(true); setEstado('');
    try {
      const fd = new FormData(); fd.set('archivo', f);
      const r = await api<{ id: string }>('/api/admin/pautas/archivo', { method: 'POST', body: fd });
      setCre({ archivoId: r.id });
    } catch (e) { setEstado(e instanceof Error ? e.message : 'No se pudo subir'); } finally { setSubiendo(false); }
  }

  async function guardar(enviar: boolean) {
    if (enviar && errores.length) { setMostrarErrores(true); window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); return; }
    setOcupado(true); setEstado('Guardando…');
    try {
      const r = await api<{ id: string }>('/api/admin/pautas', { method: 'PUT', body: JSON.stringify({ id, spec: s }) });
      setId(r.id);
      if (enviar) {
        await api('/api/admin/pautas', { method: 'POST', body: JSON.stringify({ id: r.id, accion: 'enviar' }) });
        router.push(`/admin/pautas/ver?id=${r.id}`);
        return;
      }
      if (!id) router.replace(`/admin/pautas/editar?id=${r.id}`);
      setEstado('Borrador guardado ✓');
    } catch (e) { setEstado(e instanceof Error ? e.message : 'No se pudo guardar'); } finally { setOcupado(false); }
  }

  if (!listo || !cargada) return <div className="contenido muted">Cargando…</div>;
  const g = s.segmentacion, c = s.creativo;

  return (
    <>
      <div className="barra">
        <div><Link href="/admin/pautas" className="small">← Pautas</Link><h1>{id ? 'Editar pauta' : 'Nueva pauta'}</h1></div>
        <div className="acciones">
          {estado && <span className="small muted">{estado}</span>}
          <button className="btn" onClick={() => guardar(false)} disabled={ocupado}>Guardar borrador</button>
          <button className="btn btn-p" onClick={() => guardar(true)} disabled={ocupado}>Enviar a revisión</button>
        </div>
      </div>
      <AvisoMeta c={conexion} />
      <div className="contenido">

        <section className="card">
          <h2>1. Cliente, objetivo y presupuesto</h2>
          <div className="form" style={{ marginTop: 12 }}>
            <label className="campo">Cliente<select value={s.clienteId} onChange={(e) => elegirCliente(e.target.value)}><option value="">—</option>{db.clientes.filter((x) => x.activo || x.id === s.clienteId).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
            <label className="campo">Objetivo<select value={s.objetivo} onChange={(e) => set({ objetivo: e.target.value as ObjetivoPauta })}>{Object.entries(OBJETIVOS).map(([k, o]) => <option key={k} value={k}>{o.texto}</option>)}</select></label>
            <label className="campo">Tipo de presupuesto<select value={s.presupuestoTipo} onChange={(e) => set({ presupuestoTipo: e.target.value as PautaSpec['presupuestoTipo'] })}><option value="total">Total (de toda la pauta)</option><option value="diario">Diario</option></select></label>
            <label className="campo">Presupuesto (MXN){s.presupuestoTipo === 'diario' ? ' por día' : ''}<input type="number" min={0} step={100} value={s.presupuesto} onChange={(e) => set({ presupuesto: Number(e.target.value) || 0 })} /></label>
            <label className="campo">Inicio (hora CDMX)<input type="datetime-local" value={s.inicio} onChange={(e) => set({ inicio: e.target.value })} /></label>
            <label className="campo">Fin (hora CDMX)<input type="datetime-local" value={s.fin} min={s.inicio} onChange={(e) => set({ fin: e.target.value })} /></label>
          </div>
          <p className="ayuda">{OBJETIVOS[s.objetivo].ayuda} Son <b>{diasPauta(s)} días</b> → <b>{fmt(diario, 0)}</b> al día, <b>{fmt(totalPauta(s), 0)}</b> en total. La fecha de fin es obligatoria: así la pauta nunca gasta de más por olvido.</p>
        </section>

        <section className="card">
          <h2>2. Cuenta publicitaria</h2>
          <p className="ayuda" style={{ marginTop: 0 }}>Ordenadas con el planificador de topes: primero las que tienen espacio libre para {fmt(diario, 0)}/día, luego holgura y costo histórico. Se vuelve a comprobar al aprobar y al activar.</p>
          {!s.clienteId ? <p className="muted small">Elige primero el cliente.</p> : recs.slice(0, 6).map((r, i) => (
            <div key={r.cuenta.id} className={`rec${r.cuenta.id === s.cuentaId ? ' top' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <b>{r.cuenta.nombre}</b>
                  {i === 0 && r.cabe && <span className="tag ok">Recomendada</span>}
                  {!r.cabe && <span className="tag bad">No cabe</span>}
                  {r.cuenta.id === s.cuentaId && <span className="tag brand">Elegida</span>}
                </div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <span className="small muted num">Libre {fmt(r.libre, 0)}/día</span>
                  {r.cuenta.id !== s.cuentaId && <button className="btn btn-sm" onClick={() => set({ cuentaId: r.cuenta.id, paginaId: '', paginaNombre: '', instagramId: undefined })}>Usar esta</button>}
                </div>
              </div>
              {r.usoDespues != null && <div style={{ marginTop: 6, maxWidth: 380 }}><Medidor pct={Math.min(r.usoDespues, 100)} /></div>}
              <ul>{r.motivos.slice(0, 3).map((m, j) => <li key={j}>{m}</li>)}</ul>
            </div>
          ))}
          {s.clienteId && (
            <label className="campo" style={{ marginTop: 12, maxWidth: 420 }}>U otra cuenta
              <select value={s.cuentaId} onChange={(e) => set({ cuentaId: e.target.value, paginaId: '', paginaNombre: '', instagramId: undefined })}>
                <option value="">—</option>{db.cuentas.map((x) => <option key={x.id} value={x.id}>{x.nombre} ({x.id})</option>)}
              </select>
            </label>
          )}
          {elegida && !elegida.cabe && <p className="small" style={{ color: 'var(--bad)' }}>Esta cuenta no tiene espacio para la pauta. Se podrá aprobar solo explicando por qué.</p>}
        </section>

        <section className="card">
          <h2>3. Página e identidad</h2>
          {!s.cuentaId ? <p className="muted small">Elige primero la cuenta.</p> : !conexion?.origen ? (
            <div className="form" style={{ marginTop: 12 }}>
              <label className="campo">ID de la página de Facebook<input value={s.paginaId} onChange={(e) => set({ paginaId: e.target.value.trim(), paginaNombre: db.paginas.find((p) => p.id === e.target.value.trim())?.nombre })} placeholder="Ej. 1234567890" /></label>
              <p className="ayuda">Con Meta conectado, aquí aparecen solas las páginas con las que puede anunciar esta cuenta.</p>
            </div>
          ) : (
            <div className="form" style={{ marginTop: 12 }}>
              <label className="campo">Página
                <select value={s.paginaId} onChange={(e) => { const p = paginas?.find((x) => x.id === e.target.value); set({ paginaId: e.target.value, paginaNombre: p?.nombre, instagramId: p?.instagram?.id }); }}>
                  <option value="">{paginas ? '—' : 'Cargando páginas…'}</option>
                  {(paginas ?? []).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  {s.paginaId && paginas && !paginas.some((p) => p.id === s.paginaId) && <option value={s.paginaId}>{s.paginaNombre || s.paginaId} (no disponible en esta cuenta)</option>}
                </select>
              </label>
              <label className="campo">Instagram
                <select value={s.instagramId ?? ''} onChange={(e) => set({ instagramId: e.target.value || undefined })}>
                  <option value="">Sin cuenta de Instagram propia</option>
                  {(() => { const ig = paginas?.find((p) => p.id === s.paginaId)?.instagram; return ig ? <option value={ig.id}>@{ig.username ?? ig.id}</option> : null; })()}
                </select>
              </label>
            </div>
          )}
          {errPaginas && <p className="small" style={{ color: 'var(--bad)' }}>{errPaginas}</p>}
          {paginas && paginas.length === 0 && <p className="small" style={{ color: 'var(--warn)' }}>La persona conectada a Meta no tiene ninguna página con permiso de anunciar en esta cuenta. Pide al administrador de la página que te dé acceso de anuncios.</p>}
        </section>

        <section className="card">
          <h2>4. Temas sociales, elecciones o política</h2>
          <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={s.politico} onChange={(e) => set({ politico: e.target.checked })} /> Este anuncio es sobre temas sociales, elecciones o política (categoría especial)</label>
          {s.politico && <>
            <div className="form" style={{ marginTop: 12 }}>
              <label className="campo">“Pagado por” (tal cual está aprobado en Meta)<input value={s.pagadoPor} onChange={(e) => set({ pagadoPor: e.target.value })} placeholder="Ej. Juan Pérez" /></label>
              <label className="campo">País autorizado<input value={s.pais} maxLength={2} onChange={(e) => set({ pais: e.target.value.toUpperCase() })} /></label>
            </div>
            <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={s.mediosDigitales} onChange={(e) => set({ mediosDigitales: e.target.checked })} /> Usa imagen o video realista creado o alterado digitalmente (por ejemplo, con IA)</label>
            <p className="ayuda">Meta pone el descargo que tengas aprobado y vinculado a esta cuenta publicitaria; la API no permite escribirlo libremente. Lo capturas aquí para que quien revise confirme que es el correcto. La campaña se marca como política en México ({s.pais}) y la persona conectada a Meta debe tener su autorización para anuncios políticos vigente.</p>
          </>}
        </section>

        <section className="card">
          <h2>5. Segmentación</h2>
          <div className="form" style={{ marginTop: 12 }}>
            <label className="campo">Edad mínima<input type="number" min={13} max={65} value={g.edadMin} onChange={(e) => setSeg({ edadMin: Number(e.target.value) })} /></label>
            <label className="campo">Edad máxima (65 = 65+)<input type="number" min={13} max={65} value={g.edadMax} onChange={(e) => setSeg({ edadMax: Number(e.target.value) })} /></label>
            <label className="campo">Sexo<select value={g.generos} onChange={(e) => setSeg({ generos: e.target.value as PautaSpec['segmentacion']['generos'] })}><option value="todos">Todos</option><option value="mujeres">Mujeres</option><option value="hombres">Hombres</option></select></label>
            <div className="campo">Plataformas
              <div style={{ display: 'flex', gap: 12, paddingTop: 8 }}>
                {(['facebook', 'instagram'] as const).map((p) => (
                  <label key={p} className="check"><input type="checkbox" checked={g.plataformas.length === 0 || g.plataformas.includes(p)} onChange={(e) => {
                    const actuales = g.plataformas.length ? g.plataformas : ['facebook', 'instagram'] as ('facebook' | 'instagram')[];
                    const nuevas = e.target.checked ? Array.from(new Set([...actuales, p])) : actuales.filter((x) => x !== p);
                    setSeg({ plataformas: nuevas.length === 2 ? [] : nuevas });
                  }} /> {p === 'facebook' ? 'Facebook' : 'Instagram'}</label>
                ))}
              </div>
            </div>
          </div>
          <div className="grid2" style={{ marginTop: 14 }}>
            <div>
              <div className="small muted" style={{ marginBottom: 6 }}>Ubicaciones</div>
              <div className="lista-chips" style={{ marginBottom: 8 }}>
                {g.lugares.map((l) => <button key={l.key} className="chip on" onClick={() => setSeg({ lugares: g.lugares.filter((x) => x.key !== l.key) })} title="Quitar">{l.nombre} ×</button>)}
              </div>
              {conexion?.origen
                ? <Buscador<{ key: string; nombre: string; tipo: Lugar['tipo'] }> tipo="lugares" placeholder="Buscar estado o ciudad…" etiqueta={(x) => `${x.nombre} · ${x.tipo === 'region' ? 'estado' : x.tipo === 'city' ? 'ciudad' : 'país'}`}
                    onElegir={(x) => setSeg({ lugares: [...g.lugares.filter((l) => l.key !== x.key && !(x.tipo !== 'country' && l.tipo === 'country' && l.key === 'MX')), { key: x.key, nombre: x.nombre, tipo: x.tipo }] })} />
                : <p className="small muted">Conecta Meta para buscar estados y ciudades.</p>}
              <p className="ayuda">Al agregar un estado o ciudad se quita “México” completo para no duplicar.</p>
            </div>
            <div>
              <div className="small muted" style={{ marginBottom: 6 }}>Intereses (opcional)</div>
              <div className="lista-chips" style={{ marginBottom: 8 }}>
                {g.intereses.map((x) => <button key={x.id} className="chip on" onClick={() => setSeg({ intereses: g.intereses.filter((y) => y.id !== x.id) })} title="Quitar">{x.nombre} ×</button>)}
              </div>
              {conexion?.origen
                ? <Buscador<Interes & { ruta?: string }> tipo="intereses" placeholder="Buscar interés…" etiqueta={(x) => `${x.nombre}${x.ruta ? ` · ${x.ruta}` : ''}`}
                    onElegir={(x) => setSeg({ intereses: [...g.intereses.filter((y) => y.id !== x.id), { id: x.id, nombre: x.nombre }] })} />
                : <p className="small muted">Conecta Meta para buscar intereses.</p>}
            </div>
          </div>
        </section>

        <section className="card">
          <h2>6. Creativo</h2>
          <div className="lista-chips" style={{ margin: '10px 0 12px' }}>
            {([['video', 'Video'], ['imagen', 'Imagen'], ['publicacion', 'Publicación existente']] as const).map(([k, t]) => (
              <button key={k} className={`chip${c.tipo === k ? ' on' : ''}`} onClick={() => setCre({ tipo: k })}>{t}</button>
            ))}
          </div>
          {c.tipo === 'imagen' && (
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap', marginBottom: 12 }}>
              {c.archivoId && <img src={`/api/admin/pautas/archivo?id=${c.archivoId}`} alt="Imagen del anuncio" style={{ maxWidth: 220, maxHeight: 220, borderRadius: 8, border: '1px solid var(--line)' }} />}
              <label className="campo">Imagen JPG o PNG (máx. 4 MB)<input type="file" accept="image/jpeg,image/png" disabled={subiendo} onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])} /></label>
              {subiendo && <span className="small muted">Subiendo…</span>}
            </div>
          )}
          {c.tipo === 'video' && (
            <label className="campo" style={{ marginBottom: 12 }}>URL pública del video (MP4/MOV)
              <input value={c.videoUrl ?? ''} onChange={(e) => setCre({ videoUrl: e.target.value })} placeholder="https://…/video.mp4" />
              <span className="ayuda">Debe descargarse directo, sin iniciar sesión (por ejemplo, un enlace de Dropbox con <code>?dl=1</code>). Meta lo baja al crear la pauta.</span>
            </label>
          )}
          {c.tipo === 'publicacion' && (
            <label className="campo" style={{ marginBottom: 12 }}>ID de la publicación (IDPAGINA_IDPUBLICACION)
              <input value={c.publicacionId ?? ''} onChange={(e) => { const v = e.target.value.trim(); setCre({ publicacionId: v }); if (/^\d+_\d+$/.test(v) && !s.paginaId) set({ paginaId: v.split('_')[0] }); }} placeholder="123456789_987654321" />
              <span className="ayuda">Se promociona la publicación tal cual está en la página (texto, video y comentarios incluidos).</span>
            </label>
          )}
          {c.tipo !== 'publicacion' && (
            <div className="form">
              <label className="campo" style={{ gridColumn: '1 / -1' }}>Texto principal<textarea value={c.texto} onChange={(e) => setCre({ texto: e.target.value })} rows={4} /></label>
              <label className="campo">Título (opcional)<input value={c.titulo} onChange={(e) => setCre({ titulo: e.target.value })} /></label>
              <label className="campo">Descripción (opcional)<input value={c.descripcion} onChange={(e) => setCre({ descripcion: e.target.value })} /></label>
              <label className="campo">Enlace de destino{s.objetivo === 'trafico' ? '' : ' (opcional)'}<input value={c.enlace} onChange={(e) => setCre({ enlace: e.target.value })} placeholder="https://" /></label>
              <label className="campo">Botón<select value={c.boton} onChange={(e) => setCre({ boton: e.target.value })}>{Object.entries(BOTONES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            </div>
          )}
        </section>

        <section className="card">
          <h2>7. Nombre y notas para quien revisa</h2>
          <div className="form" style={{ marginTop: 12 }}>
            <label className="campo" style={{ gridColumn: '1 / -1' }}>Nombre en Meta (campaña; el conjunto y el anuncio llevan el mismo con · CJ y · AD)
              <div style={{ display: 'flex', gap: 8 }}><input className="inp" value={s.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder={db.config.convencionNombres} /><button className="btn" onClick={sugerirNombre} type="button">Sugerir</button></div>
            </label>
            <label className="campo" style={{ gridColumn: '1 / -1' }}>Notas<textarea value={s.notas} onChange={(e) => set({ notas: e.target.value })} placeholder="Contexto, quién la pidió, qué cuidar…" /></label>
          </div>
          <p className="ayuda">Usa la convención de nombres para que el anuncio se asigne solo al cliente correcto (además, al crearla se asigna por ID).</p>
        </section>

        {(mostrarErrores || errores.length > 0) && (
          <section className="card" style={{ borderColor: errores.length ? 'var(--warn)' : 'var(--ok)' }}>
            {errores.length ? <><h2>Antes de enviar a revisión</h2><ul className="small">{errores.map((x) => <li key={x}>{x}</li>)}</ul></> : <b style={{ color: 'var(--ok)' }}>Todo listo para enviar a revisión.</b>}
          </section>
        )}
        <div className="acciones">
          <button className="btn" onClick={() => guardar(false)} disabled={ocupado}>Guardar borrador</button>
          <button className="btn btn-p" onClick={() => guardar(true)} disabled={ocupado}>Enviar a revisión</button>
          {estado && <span className="small muted">{estado}</span>}
        </div>
      </div>
    </>
  );
}

export default function Pagina() {
  return <Suspense fallback={<div className="contenido muted">Cargando…</div>}><Editor /></Suspense>;
}
