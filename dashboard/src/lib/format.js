export const TZ = 'Africa/Casablanca';

const num2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const num0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

export const mad = (v, digits = 2) => `${(digits === 0 ? num0 : num2).format(v ?? 0)} MAD`;
export const km = (v) => `${num1.format(v ?? 0)} km`;
export const int = (v) => num0.format(v ?? 0);

export function signedMad(v) {
  if (v === null || v === undefined) return '—';
  const s = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${s}${num2.format(Math.abs(v))} MAD`;
}

export const time = (iso) =>
  iso ? new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—';

export const date = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  iso ? new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, ...opts }).format(new Date(iso)) : '—';

export const dateTime = (iso) => (iso ? `${date(iso, { day: 'numeric', month: 'short' })} ${time(iso)}` : '—');

/** Date du jour (YYYY-MM-DD) à Casablanca. */
export function today(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
}

/** Libellé d'un jour YYYY-MM-DD (sans décalage de fuseau). */
export const dayLabel = (ymd, opts = { weekday: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...opts }).format(new Date(`${ymd}T12:00:00Z`));

export function duration(seconds) {
  if (!seconds && seconds !== 0) return '—';
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

export function ago(iso) {
  if (!iso) return 'jamais';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `il y a ${s} s`;
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  return `il y a ${Math.round(s / 86400)} j`;
}
