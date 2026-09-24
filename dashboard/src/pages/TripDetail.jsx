import { Link, useParams } from 'react-router-dom';
import AlertCard from '../components/AlertCard';
import { BaseMap, FitBounds, Route } from '../components/maps';
import { ErrorBox, Loading, PageTitle } from '../components/ui';
import { date, duration, km, mad, time } from '../lib/format';
import { useApi } from '../lib/useApi';

export default function TripDetail() {
  const { id } = useParams();
  const { data: trip, error, loading, reload } = useApi(`/trips/${id}`, null, { refreshMs: 10000 });
  if (loading && !trip) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  const ratio = trip.expected_fare ? trip.fare / trip.expected_fare : null;
  const rows = [
    ['Taxi', `${trip.taxi.label} (${trip.taxi.plate})`],
    ['Chauffeur', trip.driver?.name ?? '—'],
    ['Horaire', `${time(trip.started_at)} → ${trip.ended_at ? time(trip.ended_at) : 'en cours'}`],
    ['Durée', duration(trip.duration_s)],
    ['Distance', km(trip.distance_km)],
    ['Temps d\'attente', duration(trip.waiting_s)],
    ['Tarif', trip.night ? 'Nuit (+50 %)' : 'Jour'],
    ['Fin de course', trip.end_reason === 'meter_off_moving' ? '⚠ Compteur coupé en roulant' : trip.ended_at ? 'Normale' : '—'],
  ];

  return (
    <>
      <Link to="/courses" className="mb-2 inline-block text-sm font-semibold text-brand-700">← Courses</Link>
      <PageTitle title={`Course n° ${trip.id}`} subtitle={date(trip.started_at, { weekday: 'long', day: 'numeric', month: 'long' })} />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <BaseMap className="h-[45vh] lg:h-[60vh]">
          <Route points={trip.route} />
          <FitBounds points={trip.route} />
        </BaseMap>

        <div className="space-y-3">
          <div className="card">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-stone-500">Compteur</div>
                <div className="text-2xl font-bold">{mad(trip.fare)}</div>
              </div>
              <div>
                <div className="text-xs text-stone-500">Tarif théorique</div>
                <div className="text-2xl font-bold text-stone-500">{trip.expected_fare ? mad(trip.expected_fare) : '—'}</div>
              </div>
            </div>
            {ratio !== null && (
              <p className={`mt-2 text-sm ${ratio < 0.6 ? 'font-semibold text-red-700' : 'text-stone-500'}`}>
                {ratio < 0.6 ? '▲ ' : ''}Le compteur affiche {Math.round(ratio * 100)} % du tarif attendu.
              </p>
            )}
          </div>
          <dl className="card divide-y divide-stone-100 py-1 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2">
                <dt className="text-stone-500">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {trip.alerts?.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-stone-500">Alertes liées</h2>
          <div className="space-y-3">
            {trip.alerts.map((a) => <AlertCard key={a.id} alert={{ ...a, taxi: trip.taxi, driver: trip.driver }} onChange={reload} compact={false} />)}
          </div>
        </>
      )}
    </>
  );
}
