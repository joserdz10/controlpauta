'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDatos } from '@/lib/store';

export default function Login() {
  const router = useRouter();
  const { db } = useDatos();
  const [correo, setCorreo] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');

  function entrar(e: React.FormEvent) {
    e.preventDefault();
    // DEMO: sin contraseñas reales. El backend validará correo + contraseña y creará la sesión.
    const m = correo.trim().toLowerCase();
    if (m === 'admin' || m.startsWith('admin@')) return router.push('/admin');
    const c = db.clientes.find((x) => x.activo && x.usuarios.some((u) => u.activo && u.correo.toLowerCase() === m));
    if (c) return router.push(`/portal?c=${c.id}`);
    setError('No encontramos ese usuario. En la demo usa "admin" o el correo de un usuario de cliente.');
  }

  return (
    <main className="login">
      <form className="card" onSubmit={entrar}>
        <div className="logo">pautas<span>.</span></div>
        <p className="muted" style={{ textAlign: 'center', margin: 0 }}>Reportes de tus anuncios en Meta</p>
        <label className="campo">Correo<input value={correo} onChange={(e) => setCorreo(e.target.value)} autoComplete="username" autoCapitalize="none" required /></label>
        <label className="campo">Contraseña<input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" placeholder="En la demo no se valida" /></label>
        {error && <div className="small" style={{ color: 'var(--bad)' }} role="alert">{error}</div>}
        <button className="btn btn-p" style={{ padding: 11 }}>Entrar</button>
        <div className="sep" style={{ margin: '4px 0' }} />
        <div className="small muted">Accesos de prueba:</div>
        <div className="acciones">
          <button type="button" className="btn btn-sm" onClick={() => router.push('/admin')}>Entrar como administrador</button>
          {db.clientes.filter((c) => c.activo).map((c) => <button key={c.id} type="button" className="btn btn-sm" onClick={() => router.push(`/portal?c=${c.id}`)}>Ver como {c.nombre}</button>)}
        </div>
      </form>
    </main>
  );
}
