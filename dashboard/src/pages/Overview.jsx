import { Link } from 'react-router-dom';
import AlertCard from '../components/AlertCard';
import { ErrorBox, Loading, MeterBadge, PageTitle, Stat } from '../components/ui';
import { date, int, km, mad } from '../lib/format';
import { useApi } from '../lib/useApi';

export default function Overview() {
  const { data, error, loading, reload } = useApi('/overview', null, { refreshMs: 15000 });
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} />;
  const { totals, taxis, latest_alerts: alerts } = data;

  return (
    <>
      <PageTitle title="Aujourd'hui" subtitle={date(new Date().toISOString(), { weekday: 'long', day: 'numeric', month: 'long' })} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Recette enregistrée" value={mad(totals.revenue, 0)} hint={`${int(totals.trips)} courses`} />
        <Stat label="Distance en course" value={km(totals.distance_km)} />
        <Stat label="Taxis en ligne" value={`${totals.taxis_online} / ${totals.taxis}`} tone={totals.taxis_online < totals.taxis ? 'danger' : 'good'} />
        <Link to="/alertes">
          <Stat label="Alertes actives" value={totals.open_alerts} hint="Voir les alertes →" tone={totals.open_alerts ? 'danger' : 'good'} />
        </Link>
      </div>

      <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-stone-500">Par taxi</h2>
      <div className="grid gap-3 md:grid-cols-3">
        {taxis.map((t) => (
          <Link key={t.id} to={`/courses?taxi_id=${t.id}`} className="card block transition hover:ring-brand-500/40">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold">{t.label}</div>
                <div className="text-xs text-stone-500">{t.plate} · {t.current_driver ?? 'Aucun chauffeur en service'}</div>
              </div>
              <MeterBadge status={t.meter_status} online={t.online} />
            </div>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <div className="text-2xl font-bold">{mad(t.revenue)}</div>
                <div className="text-xs text-stone-500">{t.trips} courses · {km(t.distance_km)}</div>
              </div>
              {t.open_alerts > 0 && <span className="chip bg-red-100 text-red-800">▲ {t.open_alerts} alerte{t.open_alerts > 1 ? 's' : ''}</span>}
            </div>
          </Link>
        ))}
      </div>

      <div className="mb-2 mt-6 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">Dernières alertes</h2>
        <Link to="/alertes" className="text-sm font-semibold text-brand-700">Tout voir</Link>
      </div>
      <div className="space-y-3">
        {alerts.length === 0 && <div className="card text-sm text-stone-500">Aucune alerte active. 👍</div>}
        {alerts.map((a) => <AlertCard key={a.id} alert={a} onChange={reload} />)}
      </div>
    </>
  );
}
