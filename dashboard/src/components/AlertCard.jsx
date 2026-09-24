import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { dateTime, duration, time } from '../lib/format';
import { AlertTypeBadge, SeverityBadge } from './ui';
import { BaseMap, FitBounds, Route } from './maps';

export default function AlertCard({ alert, onChange, compact = false }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const path = alert.data?.path?.filter((p) => p && p[0] !== null) ?? [];

  const resolve = async () => {
    const note = window.prompt('Note de traitement (facultatif) :', 'Vu avec le chauffeur');
    if (note === null) return;
    setBusy(true);
    try {
      const updated = await api(`/alerts/${alert.id}/resolve`, { method: 'POST', body: { note } });
      onChange?.({ ...alert, ...updated });
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={`card ${alert.status === 'open' && alert.severity === 'high' ? 'border-l-4 border-red-600' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={alert.severity} />
        <AlertTypeBadge type={alert.type} />
        {alert.status === 'resolved' && <span className="chip bg-green-100 text-green-800">✓ Traitée</span>}
        {!alert.ended_at && alert.type === 'data_gap' && <span className="chip bg-red-600 text-white">En cours</span>}
        <span className="ml-auto text-xs text-stone-500">{dateTime(alert.started_at)}</span>
      </div>
      <h3 className="mt-2 font-semibold">{alert.title}</h3>
      <p className="mt-1 text-sm text-stone-600">{alert.message}</p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
        <span>🚕 {alert.taxi?.label}</span>
        <span>👤 {alert.driver?.name ?? 'Chauffeur inconnu'}</span>
        {alert.ended_at && <span>⏱ {time(alert.started_at)} → {time(alert.ended_at)} ({duration((new Date(alert.ended_at) - new Date(alert.started_at)) / 1000)})</span>}
        {alert.resolution_note && <span>📝 {alert.resolution_note}</span>}
      </div>

      {!compact && (
        <div className="mt-3 flex flex-wrap gap-2">
          {path.length > 0 && (
            <button className="btn-ghost" onClick={() => setOpen((o) => !o)}>{open ? 'Masquer la carte' : 'Voir sur la carte'}</button>
          )}
          {alert.trip_id && <Link className="btn-ghost" to={`/courses/${alert.trip_id}`}>Voir la course</Link>}
          {alert.status === 'open' && (
            <button className="btn-primary" onClick={resolve} disabled={busy}>Marquer comme traitée</button>
          )}
        </div>
      )}
      {open && path.length > 0 && (
        <div className="mt-3">
          <BaseMap className="h-64">
            <Route points={path} dashed={alert.type === 'data_gap'} color={alert.type === 'data_gap' ? '#52514e' : '#d03b3b'} />
            <FitBounds points={path} />
          </BaseMap>
          {alert.type === 'data_gap' && <p className="mt-1 text-xs text-stone-500">Pointillés : trajet inconnu entre la dernière position et la reconnexion.</p>}
        </div>
      )}
    </article>
  );
}
