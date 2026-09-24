import { Link, useSearchParams } from 'react-router-dom';
import { Empty, ErrorBox, Loading, PageTitle, Select } from '../components/ui';
import { dateTime, duration, int, km, mad, today } from '../lib/format';
import { useApi } from '../lib/useApi';

export default function Trips() {
  const [params, setParams] = useSearchParams();
  const filters = {
    from: params.get('from') ?? today(),
    to: params.get('to') ?? today(),
    taxi_id: params.get('taxi_id') ?? '',
    driver_id: params.get('driver_id') ?? '',
    flagged: params.get('flagged') ?? '',
    page: params.get('page') ?? '1',
  };
  const set = (k, v) => {
    const next = { ...filters, [k]: v, page: k === 'page' ? v : '1' };
    setParams(Object.fromEntries(Object.entries(next).filter(([, x]) => x !== '' && x !== null)));
  };

  const { data: taxis } = useApi('/taxis');
  const { data: drivers } = useApi('/drivers');
  const { data, error, loading } = useApi('/trips', filters);

  const presets = [
    ['Aujourd\'hui', today(), today()],
    ['Hier', today(-1), today(-1)],
    ['7 jours', today(-6), today()],
    ['14 jours', today(-13), today()],
  ];

  return (
    <>
      <PageTitle title="Courses" subtitle="Courses reconstituées automatiquement à partir du compteur" />

      <div className="card mb-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {presets.map(([label, from, to]) => (
            <button
              key={label}
              onClick={() => setParams({ ...Object.fromEntries(params), from, to, page: '1' })}
              className={`chip ${filters.from === from && filters.to === to ? 'bg-brand-700 text-white' : 'bg-stone-100 text-stone-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <label><span className="label">Du</span><input type="date" className="input" value={filters.from} onChange={(e) => set('from', e.target.value)} /></label>
          <label><span className="label">Au</span><input type="date" className="input" value={filters.to} onChange={(e) => set('to', e.target.value)} /></label>
          <Select label="Taxi" value={filters.taxi_id} onChange={(v) => set('taxi_id', v)} options={(taxis ?? []).map((t) => ({ value: t.id, label: t.label }))} />
          <Select label="Chauffeur" value={filters.driver_id} onChange={(v) => set('driver_id', v)} options={(drivers ?? []).map((d) => ({ value: d.id, label: d.name }))} />
          <label className="col-span-2 flex items-end gap-2 pb-2 text-sm md:col-span-1">
            <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={filters.flagged === '1'} onChange={(e) => set('flagged', e.target.checked ? '1' : '')} />
            Suspectes uniquement
          </label>
        </div>
      </div>

      <ErrorBox error={error} />
      {loading && !data && <Loading />}
      {data && (
        <>
          <div className="mb-3 grid grid-cols-3 gap-3 text-center">
            <div className="card py-3"><div className="text-xs text-stone-500">Courses</div><div className="text-lg font-bold">{int(data.summary.trips)}</div></div>
            <div className="card py-3"><div className="text-xs text-stone-500">Recette</div><div className="text-lg font-bold">{mad(data.summary.revenue, 0)}</div></div>
            <div className="card py-3"><div className="text-xs text-stone-500">Distance</div><div className="text-lg font-bold">{km(data.summary.distance_km)}</div></div>
          </div>

          {data.data.length === 0 && <Empty>Aucune course sur cette période.</Empty>}

          {/* Mobile : cartes */}
          <div className="space-y-2 md:hidden">
            {data.data.map((t) => (
              <Link key={t.id} to={`/courses/${t.id}`} className="card flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{dateTime(t.started_at)} · {t.taxi.label}</div>
                  <div className="truncate text-xs text-stone-500">{t.driver?.name ?? '—'} · {km(t.distance_km)} · {duration(t.duration_s)}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold num">{mad(t.fare)}</div>
                  <TripFlags trip={t} />
                </div>
              </Link>
            ))}
          </div>

          {/* Bureau : tableau */}
          {data.data.length > 0 && (
            <div className="card hidden overflow-x-auto p-0 md:block">
              <table className="w-full text-sm">
                <thead className="border-b border-stone-100 text-left text-xs text-stone-500">
                  <tr>
                    <th className="p-3">Début</th><th className="p-3">Taxi</th><th className="p-3">Chauffeur</th>
                    <th className="p-3 text-right">Distance</th><th className="p-3 text-right">Durée</th>
                    <th className="p-3 text-right">Compteur</th><th className="p-3 text-right">Théorique</th><th className="p-3" />
                  </tr>
                </thead>
                <tbody className="num">
                  {data.data.map((t) => (
                    <tr key={t.id} className="border-b border-stone-50 hover:bg-stone-50">
                      <td className="p-3"><Link to={`/courses/${t.id}`} className="font-medium text-brand-700">{dateTime(t.started_at)}</Link></td>
                      <td className="p-3">{t.taxi.label}</td>
                      <td className="p-3">{t.driver?.name ?? '—'}</td>
                      <td className="p-3 text-right">{km(t.distance_km)}</td>
                      <td className="p-3 text-right">{duration(t.duration_s)}</td>
                      <td className="p-3 text-right font-semibold">{mad(t.fare)}</td>
                      <td className="p-3 text-right text-stone-500">{t.expected_fare ? mad(t.expected_fare) : '—'}</td>
                      <td className="p-3"><TripFlags trip={t} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data.meta.last_page > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 text-sm">
              <button className="btn-ghost" disabled={data.meta.current_page <= 1} onClick={() => set('page', String(data.meta.current_page - 1))}>← Précédent</button>
              <span>Page {data.meta.current_page} / {data.meta.last_page}</span>
              <button className="btn-ghost" disabled={data.meta.current_page >= data.meta.last_page} onClick={() => set('page', String(data.meta.current_page + 1))}>Suivant →</button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function TripFlags({ trip }) {
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {trip.status === 'in_progress' && <span className="chip bg-green-100 text-green-800">En cours</span>}
      {trip.night && <span className="chip bg-indigo-100 text-indigo-800">☾ Nuit</span>}
      {trip.alerts_count > 0 && <span className="chip bg-red-100 text-red-800">▲ Suspecte</span>}
    </div>
  );
}
