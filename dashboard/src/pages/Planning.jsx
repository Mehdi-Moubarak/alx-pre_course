import { useState } from 'react';
import { Empty, ErrorBox, Loading, PageTitle, Select } from '../components/ui';
import { api } from '../lib/api';
import { time, today } from '../lib/format';
import { useApi } from '../lib/useApi';

/** Affectation des chauffeurs aux taxis par service. */
export default function Planning() {
  const [day, setDay] = useState(today());
  const { data: shifts, error, loading, reload } = useApi('/shifts', { from: day, to: day });
  const { data: taxis } = useApi('/taxis');
  const { data: drivers, reload: reloadDrivers } = useApi('/drivers');

  const remove = async (id) => {
    if (!window.confirm('Supprimer ce service ?')) return;
    await api(`/shifts/${id}`, { method: 'DELETE' });
    reload();
  };

  return (
    <>
      <PageTitle title="Planning" subtitle="Qui conduit quel taxi, et quand">
        <input type="date" className="input w-auto" value={day} onChange={(e) => setDay(e.target.value)} />
      </PageTitle>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <section className="space-y-3">
          <ErrorBox error={error} />
          {loading && !shifts && <Loading />}
          {shifts?.length === 0 && <Empty>Aucun service ce jour-là.</Empty>}
          {taxis?.map((t) => {
            const list = shifts?.filter((s) => s.taxi.id === t.id) ?? [];
            if (!list.length) return null;
            return (
              <div key={t.id} className="card">
                <div className="mb-2 font-semibold">{t.label} <span className="text-xs font-normal text-stone-500">{t.plate}</span></div>
                <ul className="divide-y divide-stone-100">
                  {list.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <div>
                        <div className="font-medium">{s.driver.name}</div>
                        <div className="text-xs text-stone-500">{time(s.starts_at)} → {time(s.ends_at)} · {s.trips_count} courses</div>
                      </div>
                      <button onClick={() => remove(s.id)} className="text-xs font-semibold text-stone-400 hover:text-red-700">Supprimer</button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>

        <aside className="space-y-4">
          <NewShift taxis={taxis ?? []} drivers={drivers ?? []} day={day} onCreated={reload} />
          <NewDriver onCreated={reloadDrivers} />
        </aside>
      </div>
    </>
  );
}

function NewShift({ taxis, drivers, day, onCreated }) {
  const [form, setForm] = useState({ taxi_id: '', driver_id: '', start: '06:00', end: '18:00' });
  const [error, setError] = useState(null);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    const startsAt = `${day} ${form.start}:00`;
    const endDay = form.end <= form.start ? nextDay(day) : day; // service de nuit : se termine le lendemain
    try {
      await api('/shifts', { method: 'POST', body: { taxi_id: form.taxi_id, driver_id: form.driver_id, starts_at: startsAt, ends_at: `${endDay} ${form.end}:00` } });
      onCreated();
    } catch (ex) {
      setError(Object.values(ex.errors ?? {})[0]?.[0] ?? ex.message);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-3">
      <h3 className="font-semibold">Affecter un chauffeur</h3>
      <Select label="Taxi" value={form.taxi_id} onChange={set('taxi_id')} placeholder="Choisir…" options={taxis.map((t) => ({ value: t.id, label: t.label }))} />
      <Select label="Chauffeur" value={form.driver_id} onChange={set('driver_id')} placeholder="Choisir…" options={drivers.map((d) => ({ value: d.id, label: d.name }))} />
      <div className="grid grid-cols-2 gap-3">
        <label><span className="label">Début</span><input type="time" className="input" value={form.start} onChange={(e) => set('start')(e.target.value)} /></label>
        <label><span className="label">Fin</span><input type="time" className="input" value={form.end} onChange={(e) => set('end')(e.target.value)} /></label>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button className="btn-primary w-full" disabled={!form.taxi_id || !form.driver_id}>Ajouter le service</button>
    </form>
  );
}

function NewDriver({ onCreated }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    await api('/drivers', { method: 'POST', body: { name, phone } });
    setName('');
    setPhone('');
    onCreated();
  };
  return (
    <form onSubmit={submit} className="card space-y-3">
      <h3 className="font-semibold">Nouveau chauffeur</h3>
      <label className="block"><span className="label">Nom complet</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <label className="block"><span className="label">Téléphone</span><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      <button className="btn-ghost w-full">Ajouter</button>
    </form>
  );
}

function nextDay(ymd) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
