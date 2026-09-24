import { useState } from 'react';
import AlertCard from '../components/AlertCard';
import { Empty, ErrorBox, Loading, PageTitle, Select } from '../components/ui';
import { ALERT_TYPES } from '../lib/labels';
import { useApi } from '../lib/useApi';

export default function Alerts() {
  const [status, setStatus] = useState('open');
  const [type, setType] = useState('');
  const [taxiId, setTaxiId] = useState('');
  const { data: taxis } = useApi('/taxis');
  const { data, error, loading, setData } = useApi('/alerts', { status, type, taxi_id: taxiId }, { refreshMs: 20000 });

  const onChange = (updated) =>
    setData((d) => ({
      ...d,
      data: status === 'open' ? d.data.filter((a) => a.id !== updated.id) : d.data.map((a) => (a.id === updated.id ? updated : a)),
    }));

  const counts = data?.open_counts ?? {};

  return (
    <>
      <PageTitle title="Alertes" subtitle="Anomalies détectées automatiquement sur les compteurs et les boîtiers" />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {Object.entries(ALERT_TYPES).map(([k, t]) => (
          <button
            key={k}
            onClick={() => setType(type === k ? '' : k)}
            className={`card text-left ${type === k ? 'ring-2 ring-brand-500' : ''}`}
          >
            <div className="text-xs text-stone-500"><span aria-hidden>{t.icon}</span> {t.label}</div>
            <div className="mt-1 text-2xl font-bold">{counts[k] ?? 0}</div>
            <div className="text-xs text-stone-500">active{(counts[k] ?? 0) > 1 ? 's' : ''}</div>
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-stone-200">
          {[['open', 'Actives'], ['resolved', 'Traitées'], ['all', 'Toutes']].map(([k, l]) => (
            <button key={k} onClick={() => setStatus(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${status === k ? 'bg-brand-700 text-white' : 'text-stone-600'}`}>
              {l}
            </button>
          ))}
        </div>
        <div className="w-44">
          <Select label="Taxi" value={taxiId} onChange={setTaxiId} options={(taxis ?? []).map((t) => ({ value: t.id, label: t.label }))} />
        </div>
      </div>

      <ErrorBox error={error} />
      {loading && !data && <Loading />}
      {data?.data.length === 0 && <Empty>Aucune alerte {status === 'open' ? 'active' : ''} pour ces critères.</Empty>}
      <div className="space-y-3">
        {data?.data.map((a) => <AlertCard key={a.id} alert={a} onChange={onChange} />)}
      </div>

      <details className="card mt-6 text-sm text-stone-600">
        <summary className="cursor-pointer font-semibold text-stone-800">Comment les alertes sont-elles détectées ?</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><b>Compteur éteint en déplacement</b> : plus de 2 km parcourus compteur « libre » entre deux arrêts de plus de 30 s (prise en charge / dépose d'un client sans compteur).</li>
          <li><b>Compteur coupé en course</b> : le compteur repasse à « libre » alors que le taxi roule à plus de 15 km/h.</li>
          <li><b>Coupure de données</b> : aucune donnée reçue pendant plus de 5 minutes (boîtier débranché, panne ou zone sans réseau).</li>
          <li><b>Montant anormalement bas</b> : le montant affiché est inférieur à 60 % du tarif théorique calculé à partir de la distance et du temps d'attente.</li>
        </ul>
      </details>
    </>
  );
}
