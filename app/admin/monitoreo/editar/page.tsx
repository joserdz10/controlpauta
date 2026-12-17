'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDatos } from '@/lib/store';
import type { Monitoreo } from '@/lib/tipos';
import { fint, fmt, nuevoId, resolverAnuncio } from '@/lib/logica';
import { nombrePeriodo } from '@/lib/defaults';

function Editor() {
  const params = useSearchParams();
  const router = useRouter();
  const { db, listo, periodo, guardarMonitoreo, borrarMonitoreo } = useDatos();
  const id = params.get('id');
  const existente = db.monitoreos.find((m) => m.id === id);
  const [m, setM] = useState<Monitoreo | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [cuenta, setCuenta] = useState('');
  const [soloCliente, setSoloCliente] = useState(true);
  const [soloSel, setSoloSel] = useState(false);
  const [estado, setEstado] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!listo || m) return;
    if (id && !existente) return;
    const base = existente ? structuredClone(existente) : { id: nuevoId('m'), nombre: '', clienteId: null, anuncios: [], notas: '' };
    setM(base);
    setSel(new Set(base.anuncios));
  }, [listo, id, existente, m]);

  const filas = useMemo(() => db.anuncios.map((a) => ({ a, c: resolverAnuncio(a, db.clientes, db.asignaciones).clienteId })), [db]);
  if (listo && id && !existente && !m) return <div className="contenido">Ese monitoreo no existe. <Link href="/admin/monitoreo">Volver</Link></div>;
  if (!m) return <div className="contenido muted">Cargando…</div>;

  const visibles = filas.filter(({ a, c }) =>
    (!soloSel || sel.has(a.id)) &&
    (!m.clienteId || !soloCliente || c === m.clienteId) &&
    (!cuenta || a.cuentaId === cuenta) &&
    (!estado || a.estado === estado) &&
    (!q || a.nombre.toLowerCase().includes(q.toLowerCase()) || a.campana.toLowerCase().includes(q.toLowerCase()) || a.id.includes(q)),
  ).sort((x, y) => y.a.inversion - x.a.inversion);
  const todosVis = visibles.length > 0 && visibles.every((x) => sel.has(x.a.id));
  const sinDatos = [...sel].filter((x) => !db.anuncios.some((a) => a.id === x));
  const selConDatos = db.anuncios.filter((a) => sel.has(a.id));
  const toggle = (x: string) => setSel((s) => { const n = new Set(s); if (n.has(x)) n.delete(x); else n.add(x); return n; });
  const marcarVisibles = (on: boolean) => setSel((s) => { const n = new Set(s); for (const v of visibles) { if (on) n.add(v.a.id); else n.delete(v.a.id); } return n; });

  async function guardar() {
    if (!m!.nombre.trim()) return setError('Ponle nombre al monitoreo.');
    if (!sel.size) return setError('Selecciona al menos un anuncio.');
    setGuardando(true); setError('');
    try { await guardarMonitoreo({ ...m!, anuncios: [...sel] }); router.push(`/admin/monitoreo/ver?id=${m!.id}`); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar'); window.scrollTo({ top: 0 }); }
    finally { setGuardando(false); }
  }

  return (
    <>
      <div className="barra">
        <div><Link href="/admin/monitoreo" className="small">← Monitoreo</Link><h1>{existente ? 'Editar monitoreo' : 'Nuevo monitoreo'}</h1></div>
        <div className="acciones">
          {existente && <button className="btn btn-peligro" onClick={async () => { if (window.confirm(`¿Borrar el monitoreo "${m.nombre}"? Los anuncios no se tocan.`)) { await borrarMonitoreo(m.id); router.push('/admin/monitoreo'); } }}>Borrar</button>}
          <button className="btn btn-p" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : `Guardar (${sel.size} anuncios)`}</button>
        </div>
      </div>
      <div className="contenido">
        {error && <div className="aviso bad" style={{ marginBottom: 16, borderRadius: 8 }}>{error}</div>}
        <section className="card">
          <div className="form">
            <label className="campo">Nombre *<input value={m.nombre} onChange={(e) => setM({ ...m, nombre: e.target.value })} placeholder="Ej. Hidalgo · Serie Hernández" /></label>
            <label className="campo">Cliente (opcional)
              <select value={m.clienteId ?? ''} onChange={(e) => setM({ ...m, clienteId: e.target.value || null })}>
                <option value="">Sin cliente</option>{db.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </label>
            <label className="campo">Notas<input value={m.notas ?? ''} onChange={(e) => setM({ ...m, notas: e.target.value })} placeholder="Para qué es este monitoreo" /></label>
          </div>
        </section>

        <section className="card">
          <div className="card-h">
            <div>
              <h2>Elige los anuncios ({sel.size} seleccionados)</h2>
              <p className="ayuda" style={{ margin: 0 }}>Se muestran los anuncios con inversión en {nombrePeriodo(periodo).toLowerCase()} (cámbialo arriba para ver más). Lo que selecciones se guarda aunque cambies de periodo.</p>
            </div>
            <div className="acciones">
              <button className="btn btn-sm" onClick={() => marcarVisibles(!todosVis)}>{todosVis ? 'Quitar los visibles' : `Seleccionar los ${visibles.length} visibles`}</button>
              {sel.size > 0 && <button className="btn btn-sm" onClick={() => setSel(new Set())}>Limpiar selección</button>}
            </div>
          </div>
          <div className="form" style={{ marginBottom: 12 }}>
            <label className="campo">Buscar<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, campaña o ID" /></label>
            <label className="campo">Cuenta<select value={cuenta} onChange={(e) => setCuenta(e.target.value)}><option value="">Todas</option>{db.cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
            <label className="campo">Estado<select value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos</option><option value="activo">Activos</option><option value="pausado">Pausados</option><option value="terminado">Terminados</option></select></label>
            <div className="campo" style={{ justifyContent: 'end', gap: 6 }}>
              {m.clienteId && <label className="check"><input type="checkbox" checked={soloCliente} onChange={(e) => setSoloCliente(e.target.checked)} /> Solo anuncios de este cliente</label>}
              <label className="check"><input type="checkbox" checked={soloSel} onChange={(e) => setSoloSel(e.target.checked)} /> Solo los seleccionados</label>
            </div>
          </div>
          {sinDatos.length > 0 && <p className="ayuda">{sinDatos.length} anuncio(s) seleccionado(s) no tienen datos en este periodo; siguen guardados en el monitoreo.</p>}
          <div className="tw" style={{ maxHeight: 520, overflowY: 'auto' }}>
            <table>
              <thead><tr>
                <th className="l" style={{ width: 32 }}><input type="checkbox" checked={todosVis} onChange={() => marcarVisibles(!todosVis)} aria-label="Seleccionar visibles" /></th>
                <th className="l">Anuncio</th><th className="l">Cuenta</th><th className="l">Cliente</th><th className="l">Estado</th><th>Inversión</th><th>Resultados</th><th>Costo c/u</th>
              </tr></thead>
              <tbody>
                {visibles.length === 0 && <tr><td colSpan={8} className="vacio">No hay anuncios con estos filtros.</td></tr>}
                {visibles.map(({ a, c }) => (
                  <tr key={a.id} onClick={() => toggle(a.id)} style={{ cursor: 'pointer', background: sel.has(a.id) ? 'var(--brand-soft)' : undefined }}>
                    <td className="l"><input type="checkbox" checked={sel.has(a.id)} onChange={() => toggle(a.id)} onClick={(e) => e.stopPropagation()} aria-label={`Seleccionar ${a.nombre}`} /></td>
                    <td className="nombre"><div>{a.nombre}</div><div className="muted small">{a.tipoResultado} · ID {a.id}</div></td>
                    <td className="l">{db.cuentas.find((x) => x.id === a.cuentaId)?.nombre ?? a.cuentaId}</td>
                    <td className="l">{db.clientes.find((x) => x.id === c)?.nombre ?? <span className="muted">—</span>}</td>
                    <td className="l"><span className={`tag ${a.estado === 'activo' ? 'ok' : ''}`}>{a.estado}</span></td>
                    <td>{fmt(a.inversion)}</td>
                    <td>{fint(a.resultados)}</td>
                    <td>{fmt(a.resultados ? a.inversion / a.resultados : null, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted">Seleccionados con datos en este periodo: {selConDatos.length} · {fmt(selConDatos.reduce((s, a) => s + a.inversion, 0))}</p>
        </section>
      </div>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="contenido muted">Cargando…</div>}><Editor /></Suspense>;
}
