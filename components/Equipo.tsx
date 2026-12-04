'use client';
import { useEffect, useState } from 'react';
import { nuevoId } from '@/lib/logica';

interface Admin { id: string; nombre: string; correo: string; activo: boolean; ultimoAcceso: string | null; contrasena?: string; nuevo?: boolean }

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error || `Error ${r.status}`);
  return j as T;
}

export default function Equipo() {
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [yo, setYo] = useState('');
  const [edit, setEdit] = useState<Admin | null>(null);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => { api<{ admins: Admin[]; yo: string }>('/api/admin/equipo').then((r) => { setAdmins(r.admins); setYo(r.yo); }).catch((e) => setMsg(e.message)); }, []);

  async function guardar() {
    if (!edit) return;
    setOcupado(true); setMsg('');
    try {
      const r = await api<{ admins: Admin[] }>('/api/admin/equipo', { method: 'PUT', body: JSON.stringify(edit) });
      setAdmins(r.admins); setEdit(null); setMsg('Guardado ✓');
    } catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudo guardar'); } finally { setOcupado(false); }
  }
  async function borrar(a: Admin) {
    if (!window.confirm(`¿Quitar el acceso de ${a.correo}?`)) return;
    try { const r = await api<{ admins: Admin[] }>(`/api/admin/equipo?id=${encodeURIComponent(a.id)}`, { method: 'DELETE' }); setAdmins(r.admins); setMsg(''); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'No se pudo borrar'); }
  }

  return (
    <section className="card">
      <div className="card-h">
        <div><h2>Equipo (administradores)</h2><p className="ayuda" style={{ margin: 0 }}>Los administradores ven y editan todo: clientes, cuentas, anuncios y reportes.</p></div>
        {!edit && <button className="btn" onClick={() => setEdit({ id: nuevoId('u'), nombre: '', correo: '', activo: true, ultimoAcceso: null, contrasena: '', nuevo: true })}>+ Administrador</button>}
      </div>
      {msg && <p className="small" style={{ color: msg.includes('✓') ? 'var(--ok)' : 'var(--bad)', marginTop: 0 }}>{msg}</p>}

      {edit && (
        <div className="rec" style={{ marginBottom: 14, borderColor: 'var(--brand)' }}>
          <div className="form">
            <label className="campo">Nombre<input value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} placeholder="Ej. Ana López" /></label>
            <label className="campo">Correo (con el que entra)<input type="email" value={edit.correo} onChange={(e) => setEdit({ ...edit, correo: e.target.value })} /></label>
            <label className="campo">{edit.nuevo ? 'Contraseña (mín. 8)' : 'Nueva contraseña (opcional)'}<input type="password" autoComplete="new-password" value={edit.contrasena ?? ''} onChange={(e) => setEdit({ ...edit, contrasena: e.target.value })} /></label>
            <label className="campo" style={{ justifyContent: 'end' }}><span className="check"><input type="checkbox" checked={edit.activo} disabled={edit.id === yo} onChange={(e) => setEdit({ ...edit, activo: e.target.checked })} /> Activo (puede entrar)</span></label>
          </div>
          <div className="acciones" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => setEdit(null)}>Cancelar</button>
            <button className="btn btn-p" onClick={guardar} disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </div>
      )}

      <div className="tw">
        <table>
          <thead><tr><th className="l">Nombre</th><th className="l">Correo</th><th className="l">Estado</th><th className="l">Último acceso</th><th></th></tr></thead>
          <tbody>{admins.map((a) => (
            <tr key={a.id}>
              <td className="l">{a.nombre || '—'}{a.id === yo && <span className="tag brand" style={{ marginLeft: 6 }}>Tú</span>}</td>
              <td className="l">{a.correo}</td>
              <td className="l">{a.activo ? <span className="tag ok">Activo</span> : <span className="tag">Inactivo</span>}</td>
              <td className="l small muted">{a.ultimoAcceso ? new Date(a.ultimoAcceso).toLocaleString('es-MX') : 'Nunca'}</td>
              <td><div className="acciones" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-sm" onClick={() => setEdit({ ...a, contrasena: '' })}>Editar</button>
                {a.id !== yo && <button className="btn btn-sm btn-peligro" onClick={() => borrar(a)}>Quitar</button>}
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}
