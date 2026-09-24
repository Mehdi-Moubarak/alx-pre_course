import { useState } from 'react';
import { BaseMap, TaxiMarker } from '../components/maps';
import { ErrorBox, MeterBadge, PageTitle } from '../components/ui';
import { ago, mad, time } from '../lib/format';
import { METER } from '../lib/labels';
import { useApi } from '../lib/useApi';

export default function LiveMap() {
  const { data: taxis, error } = useApi('/taxis', null, { refreshMs: 5000 });
  const [selected, setSelected] = useState(null);
  const current = taxis?.find((t) => t.id === selected);

  return (
    <>
      <PageTitle title="Carte en direct" subtitle="Positions actualisées toutes les 5 secondes">
        <div className="flex gap-3 text-xs">
          {Object.entries(METER).map(([k, m]) => (
            <span key={k} className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded-full" style={{ background: m.color }} />
              {m.label}
            </span>
          ))}
        </div>
      </PageTitle>
      <ErrorBox error={error} />

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <BaseMap className="h-[55vh] lg:h-[70vh]">
          {taxis?.map((t) => <TaxiMarker key={t.id} taxi={t} onClick={(x) => setSelected(x.id)} />)}
        </BaseMap>

        <div className="space-y-3">
          {taxis?.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelected(t.id)}
              className={`card block w-full text-left ${current?.id === t.id ? 'ring-2 ring-brand-500' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{t.label}</span>
                <MeterBadge status={t.position?.meter_status} online={t.online} />
              </div>
              <div className="mt-1 text-xs text-stone-500">
                {t.current_driver?.name ?? 'Aucun chauffeur en service'} · {t.position ? `${Math.round(t.position.speed)} km/h · ${ago(t.position.recorded_at)}` : 'aucune donnée'}
              </div>
              {t.open_trip && (
                <div className="mt-2 rounded-lg bg-green-50 p-2 text-xs text-green-900">
                  Course depuis {time(t.open_trip.started_at)} · {t.open_trip.distance_km.toFixed(1)} km · compteur {mad(t.position?.current_fare)}
                </div>
              )}
              {t.open_alerts > 0 && (
                <span className="mt-2 inline-block text-xs font-semibold text-red-700">▲ {t.open_alerts} alerte(s) active(s)</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
