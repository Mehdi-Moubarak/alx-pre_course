import { distanceKm, rand, randInt, weightedPick } from './geo.js';
import { Meter, isNight, localTime } from './meter.js';

/**
 * Un taxi simulé. Son activité est une file d'actions :
 *   drive  : rouler le long d'une polyligne
 *   stop   : rester à l'arrêt N secondes
 *   meter  : basculer le compteur (free / occupied)
 *   unplug : couper le boîtier N secondes (aucune donnée envoyée)
 * À chaque tick (5 s) on consomme les actions et on produit un point de télémétrie.
 */
export class SimTaxi {
  constructor({ config, net, tariff, driving, weights, log, forceScenario }) {
    this.id = config.taxi_id;
    this.name = config.name;
    this.config = config;
    this.net = net;
    this.driving = driving;
    this.weights = weights;
    this.forceScenario = forceScenario;
    this.log = (msg) => log(`[${this.name}] ${msg}`);
    this.meter = new Meter(tariff);
    this.node = net.randomNode();
    this.pos = net.point(this.node);
    this.speed = 0;
    this.actions = [];
    this.current = null;
    this.offlineUntil = 0;
    this.redLight = 0;
  }

  get online() {
    return this.now >= this.offlineUntil;
  }

  // ---------------------------------------------------------------- plans

  planNext() {
    const scenario = this.chooseScenario();
    const pickup = this.net.randomDestination(this.node, 0.3);
    const drop = this.net.randomDestination(pickup.to, scenario === 'meter_off_ride' ? 3 : 1.5);
    const cruise = { type: 'drive', points: pickup.points, label: `maraude vers ${this.net.name(pickup.to)}` };
    const ride = { type: 'drive', points: drop.points, label: `course vers ${this.net.name(drop.to)}` };
    const hail = [{ type: 'stop', seconds: 10 }, { type: 'meter', status: 'occupied' }, { type: 'stop', seconds: randInt(5, 10) }];
    const pay = [{ type: 'stop', seconds: 10, finalize: true }, { type: 'meter', status: 'free' }, { type: 'stop', seconds: 5 }];
    const from = this.net.name(pickup.to);
    const to = this.net.name(drop.to);

    switch (scenario) {
      case 'meter_off_ride':
        // Client pris et déposé compteur éteint (arrêts « type client » de 40 s).
        return [
          cruise,
          { type: 'log', msg: `⚠ SCÉNARIO course compteur éteint : ${from} → ${to} (${drop.km.toFixed(1)} km)` },
          { type: 'stop', seconds: 40 },
          { ...ride, label: `course NON DÉCLARÉE vers ${to}` },
          { type: 'stop', seconds: 40 },
        ];
      case 'meter_off_mid_trip':
        return [
          cruise, ...hail,
          { type: 'log', msg: `⚠ SCÉNARIO compteur coupé en cours de course : ${from} → ${to}` },
          { ...ride, meterOffAt: rand(0.3, 0.5) },
          { type: 'stop', seconds: 40 },
        ];
      case 'unplug': {
        const seconds = randInt(6 * 60, 9 * 60);
        return [
          { type: 'log', msg: `⚠ SCÉNARIO boîtier débranché pendant ${Math.round(seconds / 60)} min` },
          { type: 'unplug', seconds },
          cruise,
          { type: 'stop', seconds: 20 },
          ride,
          { type: 'stop', seconds: 20 },
        ];
      }
      case 'low_fare':
        return [
          cruise,
          { type: 'log', msg: `⚠ SCÉNARIO compteur trafiqué (tarif réduit) : ${from} → ${to}` },
          { type: 'stop', seconds: 10 }, { type: 'meter', status: 'occupied', factor: rand(0.35, 0.5) },
          { type: 'stop', seconds: 5 },
          ride, ...pay,
        ];
      default:
        return [cruise, ...hail, ride, ...pay];
    }
  }

  chooseScenario() {
    if (this.forceScenario) return this.forceScenario;
    if (Math.random() >= (this.config.misuse_probability ?? 0)) return 'normal';
    const allowed = this.config.scenarios ?? Object.keys(this.weights);
    return weightedPick(Object.fromEntries(allowed.map((s) => [s, this.weights[s] ?? 1])));
  }

  // ---------------------------------------------------------------- simulation

  /** Avance la simulation de `tickS` secondes et renvoie le point (ou null si boîtier coupé). */
  tick(now, tickS) {
    this.now = now.getTime();
    let remaining = tickS;
    let moving = false;

    while (remaining > 1e-6) {
      if (!this.current) {
        if (!this.actions.length) this.actions = this.planNext();
        this.current = { ...this.actions.shift() };
        if (this.current.type === 'drive') this.startDrive(this.current);
        if (this.current.type === 'stop') this.current.left = this.current.seconds;
      }
      const a = this.current;

      switch (a.type) {
        case 'log':
          this.log(a.msg);
          this.current = null;
          break;
        case 'meter':
          this.setMeter(a.status, now, a.factor);
          this.current = null;
          break;
        case 'unplug':
          this.offlineUntil = this.now + a.seconds * 1000;
          this.log(`boîtier débranché jusqu'à ${localTime(new Date(this.offlineUntil))}`);
          this.current = null;
          break;
        case 'stop': {
          const used = Math.min(remaining, a.left);
          a.left -= used;
          remaining -= used;
          this.speed = 0;
          this.meter.accrue(0, used, 0);
          if (a.finalize) this.meter.finalize();
          if (a.left <= 1e-6) this.current = null;
          break;
        }
        case 'drive':
          remaining = this.drive(a, remaining, now);
          moving = this.speed > 0;
          break;
      }
    }

    if (!moving && this.current?.type !== 'drive') this.speed = 0;
    if (!this.online) return null;

    return {
      taxi_id: this.id,
      timestamp: now.toISOString(),
      lat: Number(this.pos[0].toFixed(6)),
      lng: Number(this.pos[1].toFixed(6)),
      speed: Math.round(this.speed),
      meter_status: this.meter.status,
      current_fare: this.meter.fare,
    };
  }

  startDrive(a) {
    a.idx = 0; // index du segment courant
    a.total = a.points.reduce((s, p, i) => (i ? s + distanceKm(a.points[i - 1], p) : 0), 0);
    a.done = 0;
    this.log(a.label);
  }

  drive(a, seconds, now) {
    // Feu rouge / bouchon
    if (this.redLight > 0) {
      const used = Math.min(seconds, this.redLight);
      this.redLight -= used;
      this.speed = 0;
      this.meter.accrue(0, used, 0);
      return seconds - used;
    }
    if (a.done > 0.2 && a.total - a.done > 0.3 && Math.random() < this.driving.traffic_light_probability) {
      this.redLight = randInt(...this.driving.traffic_light_seconds);
      this.speed = 0;
      return seconds;
    }

    const [min, max] = isNight(now, this.meter.tariff) ? this.driving.night_speed_kmh : this.driving.day_speed_kmh;
    this.speed = Math.min(max, Math.max(min, (this.speed || rand(min, max)) + rand(-8, 8)));

    let km = (this.speed * seconds) / 3600;
    while (km > 0 && a.idx < a.points.length - 1) {
      const target = a.points[a.idx + 1];
      const seg = distanceKm(this.pos, target);
      if (km >= seg) {
        this.pos = target;
        a.idx++;
        km -= seg;
        a.done += seg;
        this.meter.accrue(seg, (seg / this.speed) * 3600, this.speed);
      } else {
        const f = km / seg;
        this.pos = [this.pos[0] + (target[0] - this.pos[0]) * f, this.pos[1] + (target[1] - this.pos[1]) * f];
        a.done += km;
        this.meter.accrue(km, (km / this.speed) * 3600, this.speed);
        km = 0;
      }
    }

    // Compteur coupé alors que le taxi roule (scénario meter_off_mid_trip)
    if (a.meterOffAt && this.meter.status === 'occupied' && a.done / a.total >= a.meterOffAt) {
      this.log(`compteur passé à LIBRE en roulant à ${Math.round(this.speed)} km/h (${this.meter.fare.toFixed(2)} MAD)`);
      this.meter.stop();
    }

    if (a.idx >= a.points.length - 1) {
      this.node = this.nodeAt(this.pos);
      this.current = null;
      return (km / this.speed) * 3600; // temps restant du tick
    }
    return 0;
  }

  nodeAt(pos) {
    return Object.keys(this.net.nodes).find((id) => distanceKm(this.net.point(id), pos) < 0.01) ?? this.node;
  }

  setMeter(status, now, factor) {
    if (status === 'occupied') {
      this.meter.start(now, factor ?? 1);
      this.log(`compteur OCCUPÉ${this.meter.night ? ' (tarif de nuit)' : ''}`);
    } else {
      this.log(`compteur LIBRE — ${this.meter.fare.toFixed(2)} MAD, ${this.meter.km.toFixed(2)} km`);
      this.meter.stop();
    }
  }
}
