'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDatos } from '@/lib/store';
import type { Cliente, ReglaAsignacion, TipoRegla } from '@/lib/tipos';
import { clientePorReglas, ETIQUETA_REGLA, fmt, nuevoId, resolverAnuncio } from '@/lib/logica';
import { EtiquetaOrigen } from '@/components/ui';

const VACIO = (plantilla: string): Cliente => ({
  id: nuevoId('c'), nombre: '', contacto: '', telefono: '', color: '#3d5afe', activo: true,
  cuentas: [], reglas: [{ id: nuevoId('r'), tipo: 'prefijo', valor: '' }], usuarios: [], plantillaReporte: plantilla, notas: '',
});

function Editor() {
  const params = useSearchParams();
  const router = useRouter();
  const { db, listo, guardarCliente, borrarCliente } = useDatos();
  const id = params.get('id');
  const existente = db.clientes.find((c) => c.id === id);
  const [c, setC] = useState<Cliente | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!listo || c) return;
    if (id && !existente) return; // aún cargando o no existe
    setC(existente ? structuredClone(existente) : VACIO(db.plantillas[0]?.id ?? ''));
  }, [listo, existente, c, db.plantillas]);

  const coincidencias = useMemo(() => {
    if (!c) return [];
    const otros = db.clientes.filter((x) => x.id !== c.id);
    return db.anuncios
      .filter((a) => clientePorReglas(a, [{ ...c, activo: true }]).length > 0)
      .map((a) => ({ a, choca: clientePorReglas(a, otros), manual: db.asignaciones.find((x) => x.anuncioId === a.id) }));
  }, [c, db]);

  if (listo && id && !existente && !c) return <div className="contenido">Ese cliente no existe. <Link href="/admin/clientes">Volver</Link></div>;
  if (!c) return <div className="contenido muted">Cargando…</div>;
  const set = <K extends keyof Cliente>(k: K, v: Cliente[K]) => setC({ ...c, [k]: v });
  const setRegla = (rid: string, cambio: Partial<ReglaAsignacion>) => set('reglas', c.reglas.map((r) => (r.id === rid ? { ...r, ...cambio } : r)));

  async function guardar() {
    if (!c!.nombre.trim()) return setError('Escribe el nombre del cliente.');
    if (!c!.reglas.some((r) => r.valor.trim())) return setError('Agrega al menos una regla para reconocer sus anuncios.');
    const correos = c!.usuarios.map((u) => u.correo.trim().toLowerCase());
    if (correos.some((m) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m))) return setError('Hay un correo de usuario inválido.');
    if (new Set(correos).size !== correos.length) return setError('Hay correos de usuario repetidos.');
    if (c!.usuarios.some((u) => !u.tieneContrasena && !u.contrasena)) return setError('Ponle contraseña a los usuarios nuevos.');
    if (c!.usuarios.some((u) => u.contrasena && u.contrasena.length < 8)) return setError('Las contraseñas deben tener al menos 8 caracteres.');
    setGuardando(true); setError('');
    try {
      await guardarCliente({ ...c!, reglas: c!.reglas.filter((r) => r.valor.trim()) });
      router.push('/admin/clientes');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally { setGuardando(false); }
  }

  const conflicto = coincidencias.filter((x) => x.choca.length > 0 && !x.manual);

  return (
    <>
      <div className="barra">
        <div><Link href="/admin/clientes" className="small">← Clientes</Link><h1>{existente ? c.nombre || 'Cliente' : 'Nuevo cliente'}</h1></div>
        <div className="acciones">
          {existente && <button className="btn btn-peligro" onClick={async () => { if (window.confirm(`¿Borrar a ${c.nombre}? Sus usuarios ya no podrán entrar y sus anuncios quedarán sin cliente.`)) { try { await borrarCliente(c.id); router.push('/admin/clientes'); } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo borrar'); } } }}>Borrar</button>}
          <button className="btn btn-p" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
      <div className="contenido">
        {error && <div className="card" style={{ borderColor: 'var(--bad)', color: 'var(--bad)', marginBottom: 16 }} role="alert">{error}</div>}

        <section className="card">
          <h2>Datos del cliente</h2>
          <div className="form" style={{ marginTop: 12 }}>
            <label className="campo">Nombre *<input value={c.nombre} onChange={(e) => set('nombre', e.target.value)} placeholder="Ej. Gobierno de Hidalgo" /></label>
            <label className="campo">Persona de contacto<input value={c.contacto} onChange={(e) => set('contacto', e.target.value)} /></label>
            <label className="campo">Teléfono<input value={c.telefono} onChange={(e) => set('telefono', e.target.value)} inputMode="tel" /></label>
            <label className="campo">Color de su reporte<input type="color" value={c.color} onChange={(e) => set('color', e.target.value)} style={{ height: 38, padding: 4 }} /></label>
            <label className="campo">Formato de reporte
              <select value={c.plantillaReporte} onChange={(e) => set('plantillaReporte', e.target.value)}>
                {db.plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </label>
            <label className="campo" style={{ justifyContent: 'end' }}>
              <span className="check"><input type="checkbox" checked={c.activo} onChange={(e) => set('activo', e.target.checked)} /> Cliente activo (puede entrar y se le asignan anuncios)</span>
            </label>
          </div>
          <label className="campo" style={{ marginTop: 14 }}>Notas internas<textarea value={c.notas ?? ''} onChange={(e) => set('notas', e.target.value)} placeholder="Solo las ve tu equipo" /></label>
        </section>

        <section className="card">
          <h2>¿En qué cuentas pueden estar sus anuncios?</h2>
          <p className="ayuda" style={{ marginBottom: 10 }}>Las reglas solo buscan en estas cuentas. Si no eliges ninguna, se busca en todas.</p>
          <div className="lista-chips">
            {db.cuentas.map((cu) => {
              const on = c.cuentas.includes(cu.id);
              return <button key={cu.id} type="button" className={`chip${on ? ' on' : ''}`} onClick={() => set('cuentas', on ? c.cuentas.filter((x) => x !== cu.id) : [...c.cuentas, cu.id])}>{on ? '✓ ' : ''}{cu.nombre}</button>;
            })}
          </div>
        </section>

        <section className="card">
          <div className="card-h">
            <div><h2>Reglas para reconocer sus anuncios</h2><p className="ayuda" style={{ margin: 0 }}>Un anuncio es de este cliente si cumple <b>cualquiera</b> de las reglas. No distingue mayúsculas ni acentos.</p></div>
            <button className="btn" onClick={() => set('reglas', [...c.reglas, { id: nuevoId('r'), tipo: 'prefijo', valor: '' }])}>+ Regla</button>
          </div>
          {c.reglas.map((r) => (
            <div key={r.id} className="regla">
              <select className="inp" value={r.tipo} onChange={(e) => setRegla(r.id, { tipo: e.target.value as TipoRegla })} aria-label="Tipo de regla">
                {(Object.keys(ETIQUETA_REGLA) as TipoRegla[]).map((t) => <option key={t} value={t}>{ETIQUETA_REGLA[t]}</option>)}
              </select>
              <input className="inp" value={r.valor} onChange={(e) => setRegla(r.id, { valor: e.target.value })} placeholder={r.tipo === 'pagina' ? 'Ej. Raíces de Hidalgo' : 'Ej. KH_'} aria-label="Valor de la regla" />
              <button className="btn btn-sm btn-peligro" onClick={() => set('reglas', c.reglas.filter((x) => x.id !== r.id))} aria-label="Quitar regla">Quitar</button>
            </div>
          ))}

          <div className="sep" />
          <h3>Vista previa: {coincidencias.length} anuncios coinciden · {fmt(coincidencias.reduce((s, x) => s + x.a.inversion, 0))}</h3>
          {conflicto.length > 0 && <p className="small" style={{ color: 'var(--bad)' }}>{conflicto.length} de ellos también coinciden con otro cliente. Resuélvelos en Anuncios o haz la regla más específica.</p>}
          {coincidencias.length === 0 ? <p className="muted small">Ningún anuncio del periodo seleccionado cumple estas reglas todavía.</p> : (
            <div className="tw" style={{ maxHeight: 320, overflowY: 'auto' }}>
              <table>
                <thead><tr><th className="l">Anuncio</th><th className="l">Cuenta</th><th>Inversión</th><th className="l">Nota</th></tr></thead>
                <tbody>
                  {coincidencias.map(({ a, choca, manual }) => (
                    <tr key={a.id}>
                      <td className="nombre">{a.nombre}</td>
                      <td className="l">{db.cuentas.find((x) => x.id === a.cuentaId)?.nombre}</td>
                      <td>{fmt(a.inversion)}</td>
                      <td className="l">{manual ? <EtiquetaOrigen o={resolverAnuncio(a, db.clientes, db.asignaciones).origen} /> : choca.length ? <span className="tag bad">También: {choca.map((x) => x.nombre).join(', ')}</span> : <span className="tag ok">OK</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-h">
            <div><h2>Usuarios del cliente</h2><p className="ayuda" style={{ margin: 0 }}>Cada usuario entra al portal y solo ve los anuncios de este cliente. Tú les asignas la contraseña y se la compartes; para cambiarla, escribe una nueva y guarda.</p></div>
            <button className="btn" onClick={() => set('usuarios', [...c.usuarios, { id: nuevoId('u'), nombre: '', correo: '', activo: true }])}>+ Usuario</button>
          </div>
          {c.usuarios.length === 0 ? <p className="muted small">Sin usuarios. El cliente no podrá entrar hasta que agregues uno.</p> : c.usuarios.map((u) => (
            <div key={u.id} className="regla" style={{ gridTemplateColumns: '1fr 1fr 1fr auto auto' }}>
              <input className="inp" placeholder="Nombre" value={u.nombre} onChange={(e) => set('usuarios', c.usuarios.map((x) => (x.id === u.id ? { ...x, nombre: e.target.value } : x)))} aria-label="Nombre del usuario" />
              <input className="inp" placeholder="correo@cliente.com" type="email" value={u.correo} onChange={(e) => set('usuarios', c.usuarios.map((x) => (x.id === u.id ? { ...x, correo: e.target.value } : x)))} aria-label="Correo del usuario" />
              <input className="inp" type="password" autoComplete="new-password" placeholder={u.tieneContrasena ? 'Nueva contraseña (opcional)' : 'Contraseña (mín. 8)'} value={u.contrasena ?? ''} onChange={(e) => set('usuarios', c.usuarios.map((x) => (x.id === u.id ? { ...x, contrasena: e.target.value } : x)))} aria-label="Contraseña del usuario" />
              <label className="check"><input type="checkbox" checked={u.activo} onChange={(e) => set('usuarios', c.usuarios.map((x) => (x.id === u.id ? { ...x, activo: e.target.checked } : x)))} /> Activo</label>
              <button className="btn btn-sm btn-peligro" onClick={() => set('usuarios', c.usuarios.filter((x) => x.id !== u.id))}>Quitar</button>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="contenido muted">Cargando…</div>}><Editor /></Suspense>;
}
