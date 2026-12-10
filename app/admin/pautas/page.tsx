'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useDatos } from '@/lib/store';
import { fmt } from '@/lib/logica';
import { OBJETIVOS, diasPauta, totalPauta, type EstadoPauta } from '@/lib/pauta';
import { api, AvisoMeta, cuando, EstadoTag, fechaCorta, useConexionMeta, type PautaCliente } from '@/components/pautas';

const PESTAÑAS: { id: string; texto: string; estados: EstadoPauta[] | null }[] = [
  { id: 'revisar', texto: 'Para revisar', estados: ['en_revision'] },
  { id: 'trabajo', texto: 'En preparación', estados: ['borrador', 'cambios'] },
  { id: 'meta', texto: 'Por crear o activar', estados: ['aprobada', 'publicando', 'error', 'en_pausa'] },
  { id: 'activas', texto: 'Activas', estados: ['activa'] },
  { id: 'todas', texto: 'Todas', estados: null },
];

export default function Pautas() {
  const { db } = useDatos();
  const [pautas, setPautas] = useState<PautaCliente[] | null>(null);
  const [yo, setYo] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState('revisar');
  const [conexion] = useConexionMeta();

  useEffect(() => {
    api<{ pautas: PautaCliente[]; yo: string }>('/api/admin/pautas')
      .then((r) => {
        setPautas(r.pautas); setYo(r.yo);
        if (!r.pautas.some((p) => p.estado === 'en_revision')) setTab(r.pautas.some((p) => ['borrador', 'cambios'].includes(p.estado)) ? 'trabajo' : 'todas');
      })
      .catch((e) => setError(e.message));
  }, []);

  const cuenta = (id: string | null) => db.cuentas.find((c) => c.id === id)?.nombre ?? id ?? '—';
  const cliente = (id: string | null) => db.clientes.find((c) => c.id === id)?.nombre ?? '—';
  const cuantas = (estados: EstadoPauta[] | null) => (pautas ?? []).filter((p) => !estados || estados.includes(p.estado)).length;
  const lista = useMemo(() => {
    const e = PESTAÑAS.find((t) => t.id === tab)?.estados;
    return (pautas ?? []).filter((p) => !e || e.includes(p.estado));
  }, [pautas, tab]);

  return (
    <>
      <div className="barra">
        <div><h1>Pautas nuevas</h1><span className="muted small">Se preparan aquí, otra persona las aprueba y solo entonces se crean en Meta (en pausa) y se activan.</span></div>
        <Link className="btn btn-p" href="/admin/pautas/editar">+ Nueva pauta</Link>
      </div>
      <AvisoMeta c={conexion} />
      <div className="contenido">
        {error && <p style={{ color: 'var(--bad)' }}>{error}</p>}
        <div className="lista-chips" style={{ marginBottom: 14 }}>
          {PESTAÑAS.map((t) => <button key={t.id} className={`chip${tab === t.id ? ' on' : ''}`} onClick={() => setTab(t.id)}>{t.texto} · {cuantas(t.estados)}</button>)}
        </div>
        <section className="card">
          {!pautas ? <p className="muted">Cargando…</p> : lista.length === 0 ? (
            <div className="vacio">{tab === 'revisar' ? 'No hay pautas esperando revisión.' : 'No hay pautas aquí.'} <Link href="/admin/pautas/editar">Crear una</Link></div>
          ) : (
            <div className="tw">
              <table>
                <thead><tr><th className="l">Pauta</th><th className="l">Cliente</th><th className="l">Cuenta</th><th className="l">Objetivo</th><th>Presupuesto</th><th className="l">Fechas</th><th className="l">Estado</th><th className="l">Movimiento</th></tr></thead>
                <tbody>
                  {lista.map((p) => (
                    <tr key={p.id}>
                      <td className="l">
                        <Link href={`/admin/pautas/ver?id=${p.id}`}><b>{p.spec.nombre || '(sin nombre)'}</b></Link>
                        {p.spec.politico && <> <span className="tag warn" title="Temas sociales, elecciones o política">Política</span></>}
                        {p.estado === 'en_revision' && p.creadoPor !== yo && <> <span className="tag brand">Te toca</span></>}
                      </td>
                      <td className="l">{cliente(p.clienteId)}</td>
                      <td className="l">{cuenta(p.cuentaId)}</td>
                      <td className="l">{OBJETIVOS[p.spec.objetivo].texto}</td>
                      <td className="num">{fmt(totalPauta(p.spec), 0)}<div className="small muted">{p.spec.presupuestoTipo === 'diario' ? `${fmt(p.spec.presupuesto, 0)}/día` : 'total'} · {diasPauta(p.spec)} d</div></td>
                      <td className="l small">{fechaCorta(p.spec.inicio)} → {fechaCorta(p.spec.fin)}</td>
                      <td className="l"><EstadoTag e={p.estado} /></td>
                      <td className="l small muted">{cuando(p.actualizado)}<div>por {p.creadoPorNombre || '—'}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
