'use client';
import type { Origen } from '@/lib/logica';

export function Tile({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="card tile">
      <div className="l">{label}</div>
      <div className="v">{value}</div>
      {note && <div className="n">{note}</div>}
    </div>
  );
}

export function Medidor({ pct, alto = 85, medio = 65 }: { pct: number | null; alto?: number; medio?: number }) {
  if (pct == null) return <span className="muted small">Sin tope</span>;
  const cls = pct >= alto ? 'bad' : pct >= medio ? 'warn' : 'ok';
  return (
    <div className="mini">
      <div className="track"><div className={`fill ${cls}`} style={{ width: `${Math.max(pct, 1)}%` }} /></div>
      <span className="num small" style={{ width: 38, textAlign: 'right' }}>{Math.round(pct)}%</span>
    </div>
  );
}

export function EtiquetaOrigen({ o }: { o: Origen }) {
  const m: Record<Origen, [string, string]> = {
    manual: ['Fijado a mano', 'brand'],
    regla: ['Por regla', 'ok'],
    conflicto: ['Dos clientes', 'bad'],
    'sin-cliente': ['Sin cliente', 'warn'],
    ignorado: ['Ignorado', ''],
  };
  const [t, c] = m[o];
  return <span className={`tag ${c}`}>{t}</span>;
}

export function Barras({ filas, color }: { filas: { key: string; label: string; value: number; texto: string }[]; color?: string }) {
  const max = Math.max(...filas.map((f) => f.value), 1);
  return (
    <div className="bars">
      {filas.map((f) => (
        <div key={f.key} title={f.label}>
          <div className="bar-label"><span>{f.label}</span><span className="num">{f.texto}</span></div>
          <div className="track"><div className="fill" style={{ width: `${(f.value / max) * 100}%`, background: color }} /></div>
        </div>
      ))}
    </div>
  );
}
