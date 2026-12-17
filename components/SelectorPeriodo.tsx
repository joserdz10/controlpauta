'use client';

import { useEffect, useState } from 'react';
import { PERIODOS, hoyMx, leerRango, nombrePeriodo, rango } from '@/lib/defaults';
import type { Periodo } from '@/lib/tipos';

/** Mes anterior completo, la opción más usada para reportes de cierre. */
function mesPasado(): { inicio: string; fin: string } {
  const h = hoyMx();
  const a = Number(h.slice(0, 4)), m = Number(h.slice(5, 7)); // m = mes actual (1–12)
  const pa = m === 1 ? a - 1 : a, pm = m === 1 ? 12 : m - 1;
  const ultimo = new Date(Date.UTC(pa, pm, 0)).getUTCDate();
  const mm = String(pm).padStart(2, '0');
  return { inicio: `${pa}-${mm}-01`, fin: `${pa}-${mm}-${ultimo}` };
}

/** Menú de periodo con la opción "Rango de fechas…" para elegir inicio y fin. */
export default function SelectorPeriodo({ value, onChange }: { value: Periodo; onChange: (p: Periodo) => void }) {
  const actual = leerRango(value);
  const [abierto, setAbierto] = useState(false);
  const [ini, setIni] = useState(actual?.inicio ?? mesPasado().inicio);
  const [fin, setFin] = useState(actual?.fin ?? mesPasado().fin);
  const [error, setError] = useState('');
  useEffect(() => { if (actual) { setIni(actual.inicio); setFin(actual.fin); } }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const aplicar = (i = ini, f = fin) => {
    const p = rango(i, f);
    if (!leerRango(p)) {
      setError(i > f ? 'La fecha de inicio va antes que la de fin.' : f > hoyMx() ? 'La fecha de fin no puede ser después de hoy.' : 'Elige un rango de hasta un año.');
      return;
    }
    setError(''); setAbierto(false); onChange(p);
  };

  return (
    <span style={{ position: 'relative', display: 'inline-flex', gap: 8, alignItems: 'center' }}>
      <select className="inp" style={{ width: 'auto', padding: '5px 8px' }} aria-label="Periodo"
        value={actual ? 'rango' : value}
        onChange={(e) => { if (e.target.value === 'rango') setAbierto(true); else { setAbierto(false); onChange(e.target.value as Periodo); } }}>
        {Object.entries(PERIODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        <option value="rango">{actual ? nombrePeriodo(value) : 'Rango de fechas…'}</option>
      </select>
      {actual && !abierto && <button className="btn btn-sm" onClick={() => setAbierto(true)}>Cambiar fechas</button>}
      {abierto && (
        <span className="card" style={{ position: 'absolute', top: '110%', left: 0, zIndex: 20, padding: 12, display: 'grid', gap: 8, minWidth: 280 }}>
          <label className="small">Desde <input className="inp" type="date" value={ini} max={hoyMx()} onChange={(e) => setIni(e.target.value)} /></label>
          <label className="small">Hasta <input className="inp" type="date" value={fin} max={hoyMx()} onChange={(e) => setFin(e.target.value)} /></label>
          <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={() => { const r = mesPasado(); setIni(r.inicio); setFin(r.fin); aplicar(r.inicio, r.fin); }}>Mes pasado</button>
          </span>
          {error && <span className="small" style={{ color: 'var(--bad, #c62828)' }}>{error}</span>}
          <span style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button className="btn btn-sm" onClick={() => { setAbierto(false); setError(''); }}>Cancelar</button>
            <button className="btn btn-sm btn-p" onClick={() => aplicar()}>Aplicar</button>
          </span>
          <span className="muted small">Un rango nuevo tarda unos segundos la primera vez, mientras se trae de Meta.</span>
        </span>
      )}
    </span>
  );
}
