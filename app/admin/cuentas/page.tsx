'use client';
import { useState } from 'react';
import { useDatos } from '@/lib/store';
import type { CuentaPublicitaria } from '@/lib/tipos';
import { espacioLibre, fmt, totales, usoPct } from '@/lib/logica';
import { Medidor } from '@/components/ui';

function FilaCuenta({ c }: { c: CuentaPublicitaria }) {
  const { db, guardarCuenta } = useDatos();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState(c);
  const [err, setErr] = useState('');
  const [guardando, setGuardando] = useState(false);
  async function guardar() {
    setGuardando(true); setErr('');
    try { await guardarCuenta(f); setEdit(false); } catch (e) { setErr(e instanceof Error ? e.message : 'No se pudo guardar'); } finally { setGuardando(false); }
  }
  const t = totales(db.anuncios.filter((a) => a.cuentaId === c.id));
  const meta = c.origenLimite === 'meta';

  return (
    <section className="card">
      <div className="card-h">
        <div>
          <h2 style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{c.nombre}
            {c.estado === 'activa' ? <span className="tag ok">Activa</span> : <span className="tag bad">{c.estado}</span>}
          </h2>
          <div className="muted small">ID {c.id} · {c.moneda}</div>
        </div>
        {!edit ? <button className="btn" onClick={() => { setF(c); setEdit(true); }}>Editar</button> : (
          <div className="acciones">
            <button className="btn" onClick={() => setEdit(false)}>Cancelar</button>
            <button className="btn btn-p" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
        )}
      </div>

      {err && <p className="small" style={{ color: 'var(--bad)' }}>{err}</p>}
      {!edit ? (
        <>
          <div className="grid3">
            <div><div className="muted small">Límite diario</div><div style={{ fontSize: 20, fontWeight: 600 }} className="num">{fmt(c.limiteDiario, 0)}</div><div className="small muted">{meta ? 'Leído de Meta' : 'Capturado a mano'}</div></div>
            <div><div className="muted small">Comprometido al día</div><div style={{ fontSize: 20, fontWeight: 600 }} className="num">{fmt(c.comprometidoDiario, 0)}</div><div className="small muted">{db.config.metaConectado ? `Leído de Meta · gastado hoy ${fmt(c.gastoHoy, 0)}` : 'Capturado a mano'}</div></div>
            <div><div className="muted small">Libre al día</div><div style={{ fontSize: 20, fontWeight: 600, color: 'var(--ok)' }} className="num">{fmt(espacioLibre(c), 0)}</div><div className="small muted">CPM 30 d: {fmt(t.cpm)}</div></div>
          </div>
          <div style={{ marginTop: 14 }}><Medidor pct={usoPct(c)} /></div>
          {c.notas && <p className="ayuda">{c.notas}</p>}
        </>
      ) : (
        <div className="form">
          <label className="campo">Límite de gasto diario (MXN)
            <input type="number" min={0} step={100} value={f.limiteDiario ?? ''} disabled={meta} onChange={(e) => setF({ ...f, limiteDiario: e.target.value === '' ? null : Number(e.target.value) })} />
            {meta && <span className="ayuda">Viene de Meta; cambia a "manual" para editarlo.</span>}
          </label>
          <label className="campo">Origen del límite
            <select value={f.origenLimite} onChange={(e) => setF({ ...f, origenLimite: e.target.value as CuentaPublicitaria['origenLimite'] })}>
              <option value="manual">Lo capturo a mano</option>
              <option value="meta" disabled={!db.config.metaConectado}>Leer de Meta{db.config.metaConectado ? '' : ' (conecta Meta primero)'}</option>
            </select>
          </label>
          <label className="campo">Comprometido al día (MXN)
            <input type="number" min={0} step={100} value={f.comprometidoDiario} disabled={db.config.metaConectado} onChange={(e) => setF({ ...f, comprometidoDiario: Number(e.target.value) || 0 })} />
            <span className="ayuda">{db.config.metaConectado ? 'Se calcula solo con los presupuestos activos en Meta.' : 'Suma de presupuestos diarios activos. Con el token de Meta se calcula solo.'}</span>
          </label>
          <label className="campo">Estado
            <select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value as CuentaPublicitaria['estado'] })}>
              <option value="activa">Activa</option><option value="restringida">Restringida</option><option value="deshabilitada">Deshabilitada</option>
            </select>
          </label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Notas<textarea value={f.notas ?? ''} onChange={(e) => setF({ ...f, notas: e.target.value })} /></label>
        </div>
      )}
    </section>
  );
}

export default function Cuentas() {
  const { db } = useDatos();
  return (
    <>
      <div className="barra"><h1>Cuentas y topes</h1><span className="muted small">El límite diario es lo máximo que la cuenta puede gastar en un día.</span></div>
      <div className="contenido">
        {db.cuentas.map((c) => <FilaCuenta key={c.id + c.limiteDiario + c.comprometidoDiario + c.estado} c={c} />)}
      </div>
    </>
  );
}
