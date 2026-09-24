import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Empty, ErrorBox, Loading, PageTitle } from '../components/ui';
import { api } from '../lib/api';
import { dayLabel, int, mad, signedMad, time, today } from '../lib/format';
import { SERIES } from '../lib/labels';
import { useApi } from '../lib/useApi';

const PERIODS = {
  week: { label: '7 jours', days: 7, bucket: 'day' },
  fortnight: { label: '14 jours', days: 14, bucket: 'day' },
  month: { label: '4 semaines', days: 28, bucket: 'week' },
};

/** Lundi de la semaine d'un jour YYYY-MM-DD. */
function mondayOf(ymd) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export default function Revenue() {
  const [period, setPeriod] = useState('week');
  const [groupBy, setGroupBy] = useState('taxi');
  const [showTable, setShowTable] = useState(false);
  const p = PERIODS[period];
  const from = today(-(p.days - 1));
  const to = today();
  const { data, error, loading } = useApi('/revenue/daily', { from, to, group_by: groupBy });

  const { rows, groups, total } = useMemo(() => {
    if (!data) return { rows: [], groups: [], total: 0 };
    // On garde les groupes ayant une recette sur la période (couleur liée à l'entité, pas au rang).
    const active = data.groups
      .map((g, i) => ({ ...g, color: SERIES[i % SERIES.length], key: `g${g.id}` }))
      .filter((g) => data.days.some((d) => d.by_group.find((b) => b.id === g.id)?.revenue > 0));
    const buckets = new Map();
    for (const d of data.days) {
      const k = p.bucket === 'week' ? mondayOf(d.date) : d.date;
      const row = buckets.get(k) ?? { key: k, label: p.bucket === 'week' ? `Sem. du ${dayLabel(k, { day: 'numeric', month: 'short' })}` : dayLabel(k), total: 0, trips: 0 };
      for (const b of d.by_group) row[`g${b.id}`] = Math.round(((row[`g${b.id}`] ?? 0) + b.revenue) * 100) / 100;
      row.total += d.total;
      row.trips += d.trips;
      buckets.set(k, row);
    }
    const r = [...buckets.values()];
    return { rows: r, groups: active, total: r.reduce((s, x) => s + x.total, 0) };
  }, [data, p.bucket]);

  return (
    <>
      <PageTitle title="Recettes" subtitle="Recette enregistrée par le compteur et montants remis par les chauffeurs" />

      <div className="card mb-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Toggle options={Object.entries(PERIODS).map(([k, v]) => [k, v.label])} value={period} onChange={setPeriod} />
          <Toggle options={[['taxi', 'Par taxi'], ['driver', 'Par chauffeur']]} value={groupBy} onChange={setGroupBy} />
          <button className="chip ml-auto bg-stone-100 text-stone-700" onClick={() => setShowTable((s) => !s)}>
            {showTable ? 'Graphique' : 'Tableau'}
          </button>
        </div>
        <div className="mb-2">
          <div className="text-xs text-stone-500">Total {p.label.toLowerCase()}</div>
          <div className="text-2xl font-bold">{mad(total, 0)}</div>
        </div>

        <ErrorBox error={error} />
        {loading && !data && <Loading />}
        {data && !showTable && (
          <div className="h-72 md:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e1e0d9" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#898781' }} tickLine={false} axisLine={{ stroke: '#c3c2b7' }} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 11, fill: '#898781' }} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => int(v)} />
                <Tooltip
                  cursor={{ fill: 'rgba(11,11,11,0.05)' }}
                  formatter={(v, name) => [mad(v), name]}
                  labelFormatter={(l, payload) => `${l} — ${mad(payload?.[0]?.payload?.total ?? 0, 0)}`}
                  contentStyle={{ borderRadius: 12, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                {groups.map((g, i) => (
                  <Bar
                    key={g.key}
                    dataKey={g.key}
                    name={g.name}
                    stackId="rev"
                    fill={g.color}
                    stroke="#ffffff"
                    strokeWidth={2}
                    radius={i === groups.length - 1 ? [4, 4, 0, 0] : 0}
                    maxBarSize={48}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        {data && showTable && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm num">
              <thead className="text-left text-xs text-stone-500">
                <tr>
                  <th className="py-2 pr-3">{p.bucket === 'week' ? 'Semaine' : 'Jour'}</th>
                  {groups.map((g) => <th key={g.key} className="py-2 pr-3 text-right">{g.name}</th>)}
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-t border-stone-100">
                    <td className="py-2 pr-3">{r.label}</td>
                    {groups.map((g) => <td key={g.key} className="py-2 pr-3 text-right">{mad(r[g.key] ?? 0, 0)}</td>)}
                    <td className="py-2 text-right font-semibold">{mad(r.total, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Declarations />
    </>
  );
}

function Toggle({ options, value, onChange }) {
  return (
    <div className="inline-flex rounded-xl bg-stone-100 p-1">
      {options.map(([k, label]) => (
        <button key={k} onClick={() => onChange(k)} className={`rounded-lg px-3 py-1 text-xs font-semibold ${value === k ? 'bg-white shadow-sm' : 'text-stone-500'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Saisie du montant remis par le chauffeur en fin de service, comparé à la recette enregistrée. */
function Declarations() {
  const [day, setDay] = useState(today(-1));
  const { data: shifts, error, loading, setData } = useApi('/shifts', { from: day, to: day });
  const { data: history } = useApi('/shifts', { from: today(-13), to: today() });

  const byDriver = useMemo(() => {
    const m = new Map();
    for (const s of history ?? []) {
      if (s.declared_amount === null) continue;
      const r = m.get(s.driver.id) ?? { name: s.driver.name, recorded: 0, declared: 0, shifts: 0 };
      r.recorded += s.recorded_amount;
      r.declared += s.declared_amount;
      r.shifts += 1;
      m.set(s.driver.id, r);
    }
    return [...m.values()].map((r) => ({ ...r, diff: r.declared - r.recorded })).sort((a, b) => a.diff - b.diff);
  }, [history]);

  const update = (s) => setData((list) => list.map((x) => (x.id === s.id ? s : x)));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <section>
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Déclaré vs enregistré</h2>
            <p className="text-sm text-stone-500">Saisissez ce que chaque chauffeur vous a remis.</p>
          </div>
          <input type="date" className="input w-auto" value={day} max={today()} onChange={(e) => setDay(e.target.value)} />
        </div>
        <ErrorBox error={error} />
        {loading && !shifts && <Loading />}
        {shifts?.length === 0 && <Empty>Aucun service planifié ce jour-là.</Empty>}
        <div className="space-y-3">
          {shifts?.map((s) => <DeclarationRow key={s.id} shift={s} onSaved={update} />)}
        </div>
      </section>

      <aside className="card h-fit">
        <h3 className="font-semibold">Écart cumulé sur 14 jours</h3>
        <p className="mb-2 text-xs text-stone-500">Services déjà déclarés uniquement</p>
        {byDriver.length === 0 && <p className="text-sm text-stone-500">Aucune déclaration.</p>}
        <ul className="divide-y divide-stone-100 text-sm">
          {byDriver.map((d) => (
            <li key={d.name} className="flex items-center justify-between gap-2 py-2">
              <div>
                <div className="font-medium">{d.name}</div>
                <div className="text-xs text-stone-500">{d.shifts} services · {Math.round((d.declared / (d.recorded || 1)) * 100)} % remis</div>
              </div>
              <DiffBadge value={d.diff} recorded={d.recorded} />
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

function DiffBadge({ value, recorded }) {
  if (value === null || value === undefined) return <span className="chip bg-stone-100 text-stone-500">Non saisi</span>;
  const ratio = recorded ? Math.abs(value) / recorded : 0;
  if (value >= 0 || ratio < 0.03) return <span className="chip bg-green-100 text-green-800 num">✓ {signedMad(value)}</span>;
  if (ratio < 0.08) return <span className="chip bg-orange-100 text-orange-800 num">● {signedMad(value)}</span>;
  return <span className="chip bg-red-100 text-red-800 num">▲ {signedMad(value)}</span>;
}

function DeclarationRow({ shift, onSaved }) {
  const [value, setValue] = useState(shift.declared_amount ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const dirty = String(value) !== String(shift.declared_amount ?? '');
  const preview = value === '' ? null : Math.round((Number(value) - shift.recorded_amount) * 100) / 100;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const s = await api(`/shifts/${shift.id}/declaration`, { method: 'PUT', body: { declared_amount: value === '' ? null : Number(value) } });
      onSaved(s);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold">{shift.driver.name}</div>
          <div className="text-xs text-stone-500">{shift.taxi.label} · {time(shift.starts_at)} → {time(shift.ends_at)} · {shift.trips_count} courses</div>
        </div>
        <DiffBadge value={dirty ? preview : shift.difference} recorded={shift.recorded_amount} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <div>
          <div className="label">Enregistré (compteur)</div>
          <div className="py-2 text-lg font-bold num">{mad(shift.recorded_amount)}</div>
        </div>
        <label>
          <span className="label">Remis par le chauffeur</span>
          <input type="number" inputMode="decimal" step="0.01" min="0" className="input num" placeholder="0,00" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <button className="btn-primary col-span-2 md:col-span-1" disabled={!dirty || busy}>{busy ? '…' : 'Enregistrer'}</button>
      </div>
      {preview !== null && (
        <p className={`mt-2 text-sm ${preview < 0 ? 'text-red-700' : 'text-green-700'}`}>
          {preview < 0 ? `Il manque ${mad(-preview)} par rapport au compteur.` : preview > 0 ? `${mad(preview)} de plus que le compteur (pourboires ?).` : 'Montant conforme au compteur.'}
        </p>
      )}
      {err && <p className="mt-1 text-sm text-red-700">{err}</p>}
    </form>
  );
}
