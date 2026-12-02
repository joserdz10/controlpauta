'use client';
import { useState } from 'react';

export default function Login() {
  const [correo, setCorreo] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setCargando(true);
    try {
      const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ correo, contrasena: pass }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.destino) { window.location.href = j.destino; return; }
      setError(j.error || 'No se pudo entrar');
    } catch { setError('Sin conexión. Intenta de nuevo.'); }
    finally { setCargando(false); }
  }

  return (
    <main className="login">
      <form className="card" onSubmit={entrar}>
        <div className="logo">pautas<span>.</span></div>
        <p className="muted" style={{ textAlign: 'center', margin: 0 }}>Reportes de tus anuncios en Meta</p>
        <label className="campo">Correo<input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} autoComplete="username" autoCapitalize="none" required /></label>
        <label className="campo">Contraseña<input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" required /></label>
        {error && <div className="small" style={{ color: 'var(--bad)' }} role="alert">{error}</div>}
        <button className="btn btn-p" style={{ padding: 11 }} disabled={cargando}>{cargando ? 'Entrando…' : 'Entrar'}</button>
        <p className="small muted" style={{ textAlign: 'center', margin: 0 }}>¿Olvidaste tu contraseña? Pídele a tu agencia que te asigne una nueva.</p>
      </form>
    </main>
  );
}
