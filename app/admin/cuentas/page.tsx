'use client';
import { useState } from 'react';
import { useDatos } from '@/lib/store';
import type { CuentaPublicitaria } from '@/lib/tipos';
import { espacioLibre, fmt, totales, usoPct } from '@/lib/logica';
import { Medidor } from '@/components/ui';

const WINDSOR_URL = 'https://onboard.windsor.ai/';
const err = (e: unknown) => (e instanceof Error ? e.message : 'Algo falló');

function Estado({ c }: { c: CuentaPublicitaria }) {
  const { db } = useDatos();
  return (
    <div className="acciones" style={{ gap: 6 }}>
      {c.windsorVisto ? <span className="tag ok" title={`Última vez: ${new Date(c.windsorVisto).toLocaleString('es-MX')}`}>Windsor ✓</span>
        : <span className="tag warn" title="Aún no llegan anuncios de esta cuenta desde Windsor">Windsor: pendiente</span>}
      {!db.config.metaConectado ? <span className="tag">Meta: sin conectar</span>
        : c.metaOk ? <span className="tag ok">Meta ✓</span>
        : c.metaOk === false ? <span className="tag bad" title={c.metaError ?? ''}>Meta: sin acceso</span>
        : <span className="tag">Meta: sin revisar</span>}
    </div>
  );
}

function FilaCuenta({ c }: { c: CuentaPublicitaria }) {
  const { db, guardarCuenta, accionCuenta } = useDatos();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState(c);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const t = totales(db.anuncios.filter((a) => a.cuentaId === c.id));
  const meta = c.origenLimite === 'meta';

  async function correr(fn: () => Promise<void>) {
    setOcupado(true); setMsg('');
    try { await fn(); } catch (e) { setMsg(err(e)); } finally { setOcupado(false); }
  }

  return (
    <section className="card">
      <div className="card-h">
        <div>
          <h2 style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>{c.nombre}
            {c.estado === 'activa' ? <span className="tag ok">Activa</span> : <span className="tag bad">{c.estado}</span>}
          </h2>
          <div className="muted small" style={{ marginBottom: 6 }}>ID {c.id} · {c.moneda}</div>
          <Estado c={c} />
        </div>
        {!edit ? (
          <div className="acciones">
            {db.config.metaConectado && <button className="btn btn-sm" disabled={ocupado} onClick={() => correr(async () => {
              const r = await accionCuenta('verificar', c.id);
              setMsg(r.meta?.ok ? 'Meta: leída correctamente ✓' : `Meta: ${r.meta?.error ?? 'sin acceso'}`);
            })}>{ocupado ? 'Revisando…' : 'Verificar con Meta'}</button>}
            <button className="btn btn-sm" onClick={() => { setF(c); setEdit(true); }}>Editar</button>
            <button className="btn btn-sm btn-peligro" disabled={ocupado} onClick={() => {
              if (window.confirm(`¿Ocultar ${c.nombre}? Deja de aparecer en la plataforma, pero no se borra nada y la puedes volver a mostrar.`)) correr(async () => { await accionCuenta('ocultar', c.id); });
            }}>Ocultar</button>
          </div>
        ) : (
          <div className="acciones">
            <button className="btn" onClick={() => setEdit(false)}>Cancelar</button>
            <button className="btn btn-p" disabled={ocupado} onClick={() => correr(async () => { await guardarCuenta(f); setEdit(false); })}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
          </div>
        )}
      </div>
      {msg && <p className="small" style={{ color: msg.includes('✓') ? 'var(--ok)' : 'var(--bad)', marginTop: 0 }}>{msg}</p>}
      {c.metaOk === false && c.metaError && !msg && <p className="ayuda" style={{ color: 'var(--bad)', marginTop: 0 }}>Meta dice: {c.metaError}. Revisa que la cuenta esté en tu Business Manager y asignada al usuario del sistema con “Ver rendimiento”.</p>}

      {!edit ? (
        <>
          <div className="grid3">
            <div><div className="muted small">Límite diario</div><div style={{ fontSize: 20, fontWeight: 600 }} className="num">{fmt(c.limiteDiario, 0)}</div><div className="small muted">{meta ? 'Leído de Meta' : 'Capturado a mano'}</div></div>
            <div><div className="muted small">Comprometido al día</div><div style={{ fontSize: 20, fontWeight: 600 }} className="num">{fmt(c.comprometidoDiario, 0)}</div><div className="small muted">{c.comprometidoOrigen === 'meta' ? `Leído de Meta · gastado hoy ${fmt(c.gastoHoy, 0)}` : c.comprometidoOrigen === 'windsor' ? 'Calculado con los presupuestos activos (Windsor)' : 'Capturado a mano'}</div></div>
            <div><div className="muted small">Libre al día</div><div style={{ fontSize: 20, fontWeight: 600, color: 'var(--ok)' }} className="num">{fmt(espacioLibre(c), 0)}</div><div className="small muted">CPM del periodo: {fmt(t.cpm)}</div></div>
          </div>
          <div style={{ marginTop: 14 }}><Medidor pct={usoPct(c)} /></div>
          {c.notas && <p className="ayuda">{c.notas}</p>}
        </>
      ) : (
        <div className="form">
          <label className="campo">Límite de gasto diario ({c.moneda})
            <input type="number" min={0} step={100} value={f.limiteDiario ?? ''} disabled={meta} onChange={(e) => setF({ ...f, limiteDiario: e.target.value === '' ? null : Number(e.target.value) })} />
            {meta ? <span className="ayuda">Viene de Meta; cambia a “manual” para editarlo.</span> : <span className="ayuda">Lo ves en Ads Manager → Facturación / Límites de gasto de la cuenta.</span>}
          </label>
          <label className="campo">Origen del límite
            <select value={f.origenLimite} onChange={(e) => setF({ ...f, origenLimite: e.target.value as CuentaPublicitaria['origenLimite'] })}>
              <option value="manual">Lo capturo a mano</option>
              <option value="meta" disabled={!db.config.metaConectado}>Leer de Meta{db.config.metaConectado ? '' : ' (conecta Meta primero)'}</option>
            </select>
          </label>
          <label className="campo">Comprometido al día ({c.moneda})
            <input type="number" min={0} step={100} value={f.comprometidoDiario} disabled={c.comprometidoOrigen === 'meta' || c.comprometidoOrigen === 'windsor'} onChange={(e) => setF({ ...f, comprometidoDiario: Number(e.target.value) || 0 })} />
            <span className="ayuda">{c.comprometidoOrigen === 'meta' || c.comprometidoOrigen === 'windsor' ? 'Se calcula solo con los presupuestos de las campañas activas cada vez que se actualiza.' : 'Se calculará solo en la próxima actualización.'}</span>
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

function AgregarCuenta({ alCerrar }: { alCerrar: () => void }) {
  const { db, accionCuenta } = useDatos();
  const [id, setId] = useState('');
  const [nombre, setNombre] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [res, setRes] = useState<{ id: string; meta: { ok: boolean; error?: string; nombre?: string } | null } | null>(null);
  const valido = /^(act_)?\d{5,25}$/i.test(id.trim());

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true); setError('');
    try { setRes(await accionCuenta('agregar', id, nombre)); } catch (e2) { setError(err(e2)); } finally { setOcupado(false); }
  }

  return (
    <section className="card" style={{ borderColor: 'var(--brand)', marginBottom: 16 }}>
      <div className="card-h"><h2>Agregar cuenta publicitaria</h2><button className="btn btn-sm" onClick={alCerrar}>Cerrar</button></div>
      {!res ? (
        <form onSubmit={agregar}>
          <div className="form">
            <label className="campo">ID de la cuenta *
              <input value={id} onChange={(e) => setId(e.target.value)} placeholder="Ej. 176930541782442 o act_176930541782442" inputMode="numeric" autoFocus />
              <span className="ayuda">Está en Ads Manager, en el selector de cuentas o en la dirección (act=…).</span>
            </label>
            <label className="campo">Nombre (opcional)
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={db.config.metaConectado ? 'Se toma de Meta si lo dejas vacío' : 'Ej. Cliente Norte'} />
            </label>
          </div>
          {error && <p className="small" style={{ color: 'var(--bad)' }}>{error}</p>}
          <div className="acciones" style={{ marginTop: 14 }}>
            <button className="btn btn-p" disabled={!valido || ocupado}>{ocupado ? 'Agregando y verificando…' : 'Agregar'}</button>
            {id && !valido && <span className="small" style={{ color: 'var(--bad)' }}>El ID debe ser solo números.</span>}
          </div>
        </form>
      ) : (
        <div>
          <ol style={{ lineHeight: 1.9, paddingLeft: 20, margin: 0 }}>
            <li><b>Registrada en la plataforma</b> ✓ <span className="muted small">(ID {res.id})</span></li>
            <li><b>Meta (topes y presupuestos):</b>{' '}
              {!db.config.metaConectado ? <span className="muted">Meta sin conectar (Configuración → Conexiones); el tope se captura a mano.</span>
                : res.meta?.ok ? <span style={{ color: 'var(--ok)' }}>✓ leída{res.meta.nombre ? ` — ${res.meta.nombre}` : ''}</span>
                : <span style={{ color: 'var(--bad)' }}>✗ {res.meta?.error}. Comparte la cuenta con tu Business Manager y asígnala al usuario del sistema con “Ver rendimiento”; luego usa “Verificar con Meta”.</span>}
            </li>
            <li><b>Windsor (resultados de anuncios):</b> conéctala en Windsor: entra con el perfil de Facebook que tiene acceso a la cuenta y, cuando Facebook pregunte, selecciónala (o “todas las actuales y futuras”). Después regresa y da clic en <b>Actualizar ahora</b>.{' '}
              <a className="btn btn-sm" href={WINDSOR_URL} target="_blank" rel="noopener noreferrer">Abrir Windsor</a>
            </li>
          </ol>
          <div className="acciones" style={{ marginTop: 14 }}>
            <button className="btn" onClick={() => { setRes(null); setId(''); setNombre(''); }}>Agregar otra</button>
            <button className="btn btn-p" onClick={alCerrar}>Listo</button>
          </div>
        </div>
      )}
    </section>
  );
}

export default function Cuentas() {
  const { db, cuentasOcultas, accionCuenta } = useDatos();
  const [agregando, setAgregando] = useState(false);
  const [verOcultas, setVerOcultas] = useState(false);
  return (
    <>
      <div className="barra">
        <div><h1>Cuentas y topes</h1><span className="muted small">El límite diario es lo máximo que la cuenta puede gastar en un día.</span></div>
        <div className="acciones"><button className="btn btn-p" onClick={() => setAgregando(true)}>+ Agregar cuenta</button></div>
      </div>
      <div className="contenido">
        {agregando && <AgregarCuenta alCerrar={() => setAgregando(false)} />}
        {db.cuentas.length === 0 && !agregando && <div className="card vacio">Aún no hay cuentas. Da clic en “+ Agregar cuenta”.</div>}
        {db.cuentas.map((c) => <FilaCuenta key={[c.id, c.limiteDiario, c.comprometidoDiario, c.estado, c.metaOk, c.windsorVisto].join('|')} c={c} />)}

        {cuentasOcultas.length > 0 && (
          <section className="card" style={{ marginTop: 16 }}>
            <button className="btn btn-sm" onClick={() => setVerOcultas(!verOcultas)}>{verOcultas ? 'Esconder' : 'Ver'} cuentas ocultas ({cuentasOcultas.length})</button>
            {verOcultas && cuentasOcultas.map((c) => (
              <div key={c.id} className="acciones" style={{ justifyContent: 'space-between', marginTop: 10 }}>
                <span>{c.nombre} <span className="muted small">· ID {c.id}</span></span>
                <button className="btn btn-sm" onClick={() => accionCuenta('mostrar', c.id)}>Volver a mostrar</button>
              </div>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
