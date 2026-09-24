/**
 * Compteur (taximètre) de petit taxi : prise en charge + distance + attente,
 * minimum de perception, majoration de nuit. Les valeurs viennent de
 * shared/tariff.json.
 */
export class Meter {
  constructor(tariff) {
    this.tariff = tariff;
    this.reset();
  }

  reset() {
    this.status = 'free';
    this.km = 0;
    this.waitingS = 0;
    this.night = false;
    this.factor = 1; // < 1 = compteur trafiqué (scénario low_fare)
    this.finalized = false;
  }

  start(date, factor = 1) {
    this.reset();
    this.status = 'occupied';
    this.night = isNight(date, this.tariff);
    this.factor = factor;
  }

  accrue(km, seconds, speedKmh) {
    if (this.status !== 'occupied' || this.finalized) return;
    this.km += km;
    if (speedKmh < this.tariff.waiting_speed_kmh) this.waitingS += seconds;
  }

  /** Arrivée : le chauffeur applique le minimum de perception. */
  finalize() {
    this.finalized = true;
  }

  get fare() {
    if (this.status !== 'occupied') return 0;
    const t = this.tariff;
    let fare = t.base_fare + this.km * t.per_km + (this.waitingS / 60) * t.waiting_per_minute;
    if (this.finalized) fare = Math.max(fare, t.minimum_fare);
    if (this.night) fare *= t.night_multiplier;
    fare *= this.factor;
    const step = t.meter_step ?? 0.1;
    return Math.round(Math.floor(fare / step + 1e-9) * step * 100) / 100;
  }

  stop() {
    this.status = 'free';
  }
}

export function localTime(date, timeZone = 'Africa/Casablanca') {
  return new Intl.DateTimeFormat('fr-FR', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
}

export function isNight(date, tariff) {
  const hm = localTime(date);
  const { night_start: start, night_end: end } = tariff;
  return start > end ? hm >= start || hm < end : hm >= start && hm < end;
}
