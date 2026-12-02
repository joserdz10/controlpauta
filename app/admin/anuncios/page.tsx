'use client';
import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDatos } from '@/lib/store';
import { fmt, fint, resolverAnuncio, type Origen } from '@/lib/logica';
import { EtiquetaOrigen } from '@/components/ui';

type Filtro = 'todos' | Origen;

function Anuncios() {
  const params = useSearchParams();
  const { db, asignar, quitarAsignaciones } = useDatos();
  const [msg, setMsg] = useState('');
  const [filtro, setFiltro] = useState<Filtro>((params.get('f') as Filtro) || 'todos');
  const [cuenta, setCuenta] = useState('');
  const [cliente, setCliente] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [destino, setDestino] = useState('');

  const filas = useMemo(() => db.anuncios.map((a) => ({ a, r: resolverAnuncio(a, db.clientes, db.asignaciones) })), [db]);
  const conteo = (o: Origen) => filas.filter((x) => x.r.origen === o).length;
  const visibles = filas.filter(({ a, r }) =>
    (filtro === 'todos' || r.origen === filtro) &&
    (!cuenta || a.cuentaId === cuenta) &&
    (!cliente || r.clienteId === cliente) &&
    (!q || a.nombre.toLowerCase().includes(q.toLowerCase()) || a.id.includes(q)),
  ).sort((x, y) => y.a.inversion - x.a.inversion);

  const nombreCliente = (id: string | null) => db.clientes.find((c) => c.id === id)?.nombre;
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const todosSel = visibles.length > 0 && visibles.every((x) => sel.has(x.a.id));

  async function aplicar() {
    if (!sel.size || !destino) return;
    try { await asignar([...sel], destino === '__ignorar' ? null : destino); setSel(new Set()); setDestino(''); setMsg(''); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudo guardar'); }
  }
  async function aReglas() {
    try { await quitarAsignaciones([...sel]); setSel(new Set()); setMsg(''); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudo guardar'); }
  }

  const FILTROS: [Filtro, string][] = [
    ['todos', `Todos (${filas.length})`], ['sin-cliente', `Sin cliente (${conteo('sin-cliente')})`], ['conflicto', `Dos clientes (${conteo('conflicto')})`],
    ['regla', `Por regla (${conteo('regla')})`], ['manual', `Fijados a mano (${conteo('manual')})`], ['ignorado', `Ignorados (${conteo('ignorado')})`],
  ];

  return (
    <>
      <div className="barra"><h1>Anuncios</h1><span className="muted small">Asigna cada anuncio a su cliente. Lo que fijes a mano queda ligado al ID aunque le cambien el nombre.</span></div>
      <div className="contenido">
        <div className="lista-chips" style={{ marginBottom: 14 }}>
          {FILTROS.map(([f, t]) => <button key={f} className={`chip${filtro === f ? ' on' : ''}`} onClick={() => { setFiltro(f); setSel(new Set()); }}>{t}</button>)}
        </div>
        <div className="form" style={{ marginBottom: 14 }}>
          <label className="campo">Buscar<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o ID del anuncio" /></label>
          <label className="campo">Cuenta<select value={cuenta} onChange={(e) => setCuenta(e.target.value)}><option value="">Todas</option>{db.cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
          <label className="campo">Cliente<select value={cliente} onChange={(e) => setCliente(e.target.value)}><option value="">Todos</option>{db.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
        </div>

        <div className="card" style={{ padding: 12, marginBottom: 12, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <b>{sel.size} seleccionados</b>
          <select className="inp" style={{ width: 'auto', minWidth: 240 }} value={destino} onChange={(e) => setDestino(e.target.value)} aria-label="Asignar a">
            <option value="">Asignar a…</option>
            {db.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            <option value="__ignorar">No es de ningún cliente (ignorar)</option>
          </select>
          <button className="btn btn-p" disabled={!sel.size || !destino} onClick={aplicar}>Aplicar</button>
          {sel.size > 0 && <button className="btn" onClick={aReglas}>Volver a reglas</button>}
          {msg && <span className="small" style={{ color: 'var(--bad)' }}>{msg}</span>}
        </div>

        <div className="tw">
          <table>
            <thead><tr>
              <th className="l" style={{ width: 32 }}><input type="checkbox" checked={todosSel} onChange={() => setSel(todosSel ? new Set() : new Set(visibles.map((x) => x.a.id)))} aria-label="Seleccionar todos" /></th>
              <th className="l">Anuncio</th><th className="l">Cuenta</th><th className="l">Página</th><th>Inversión</th><th>Impresiones</th><th className="l">Cliente</th><th className="l">Cómo</th>
            </tr></thead>
            <tbody>
              {visibles.length === 0 && <tr><td colSpan={8} className="vacio">No hay anuncios con estos filtros.</td></tr>}
              {visibles.map(({ a, r }) => (
                <tr key={a.id}>
                  <td className="l"><input type="checkbox" checked={sel.has(a.id)} onChange={() => toggle(a.id)} aria-label={`Seleccionar ${a.nombre}`} /></td>
                  <td className="nombre"><div>{a.nombre}</div><div className="muted small">ID {a.id}</div></td>
                  <td className="l">{db.cuentas.find((c) => c.id === a.cuentaId)?.nombre}</td>
                  <td className="l">{a.pagina}</td>
                  <td>{fmt(a.inversion)}</td>
                  <td>{fint(a.impresiones)}</td>
                  <td className="l">{nombreCliente(r.clienteId) ?? (r.origen === 'conflicto' ? r.candidatos.map((c) => c.nombre).join(' / ') : <span className="muted">—</span>)}</td>
                  <td className="l"><EtiquetaOrigen o={r.origen} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="contenido muted">Cargando…</div>}><Anuncios /></Suspense>;
}
