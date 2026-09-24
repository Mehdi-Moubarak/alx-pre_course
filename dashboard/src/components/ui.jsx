import { ALERT_TYPES, SEVERITY } from '../lib/labels';

export function PageTitle({ title, subtitle, children }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold md:text-2xl">{title}</h1>
        {subtitle && <p className="text-sm text-stone-500">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Stat({ label, value, hint, tone }) {
  const toneClass = tone === 'danger' ? 'text-red-700' : tone === 'good' ? 'text-green-700' : 'text-stone-900';
  return (
    <div className="card">
      <div className="text-xs font-medium text-stone-500">{label}</div>
      <div className={`mt-1 whitespace-nowrap text-xl font-bold md:text-2xl ${toneClass}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-stone-500">{hint}</div>}
    </div>
  );
}

export function Loading() {
  return <div className="py-10 text-center text-sm text-stone-500">Chargement…</div>;
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return <div className="card bg-red-50 text-sm text-red-800">Erreur : {error.message}</div>;
}

export function Empty({ children }) {
  return <div className="card py-10 text-center text-sm text-stone-500">{children}</div>;
}

export function SeverityBadge({ severity }) {
  const s = SEVERITY[severity] ?? SEVERITY.low;
  return (
    <span className={`chip ${s.className}`}>
      <span aria-hidden>{s.icon}</span>
      {s.label}
    </span>
  );
}

export function AlertTypeBadge({ type }) {
  const t = ALERT_TYPES[type] ?? { label: type, icon: '•' };
  return (
    <span className="chip bg-stone-100 text-stone-700">
      <span aria-hidden>{t.icon}</span>
      {t.label}
    </span>
  );
}

export function MeterBadge({ status, online = true }) {
  if (!online) return <span className="chip bg-stone-200 text-stone-600">○ Hors ligne</span>;
  if (status === 'occupied') return <span className="chip bg-green-100 text-green-800">● Occupé</span>;
  if (status === 'free') return <span className="chip bg-blue-100 text-blue-800">○ Libre</span>;
  return <span className="chip bg-stone-100 text-stone-500">— Inconnu</span>;
}

export function Select({ label, value, onChange, options, placeholder = 'Tous' }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
