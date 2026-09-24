import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RoadNetwork } from './roads.js';
import { SimTaxi } from './taxi.js';
import { localTime } from './meter.js';

const here = dirname(fileURLToPath(import.meta.url));
const SHARED_DIR = process.env.SHARED_DIR ?? resolve(here, '../../shared');
const API_URL = (process.env.API_URL ?? 'http://localhost:8000/api').replace(/\/$/, '');
const TICK_SECONDS = Number(process.env.TICK_SECONDS ?? 5);
const FORCE_SCENARIO = process.env.FORCE_SCENARIO || null; // normal | meter_off_ride | meter_off_mid_trip | unplug | low_fare
// Option de test : démarre l'horloge simulée dans le passé et rattrape le temps réel en accéléré.
const SIM_START = process.env.SIM_START ? new Date(process.env.SIM_START) : null;
const MAX_BUFFER = 720; // 1 h de points gardés en mémoire si l'API est injoignable

const tariff = JSON.parse(readFileSync(resolve(SHARED_DIR, 'tariff.json'), 'utf8'));
const config = JSON.parse(readFileSync(resolve(here, '../config/taxis.json'), 'utf8'));
const net = new RoadNetwork(resolve(SHARED_DIR, 'casablanca-roads.json'));

const log = (msg) => console.log(`${localTime(new Date())} ${msg}`);

const taxis = config.taxis.map(
  (t) => new SimTaxi({
    config: t, net, tariff, log,
    driving: config.driving,
    weights: config.scenario_weights,
    forceScenario: FORCE_SCENARIO,
  }),
);
const buffers = new Map(taxis.map((t) => [t.id, []]));

/** Envoi comme le ferait un vrai boîtier : stockage local puis envoi par lot si le réseau revient. */
async function send(taxi, point) {
  const buffer = buffers.get(taxi.id);
  buffer.push(point);
  if (buffer.length > MAX_BUFFER) buffer.splice(0, buffer.length - MAX_BUFFER);

  const body = buffer.length === 1 ? buffer[0] : { points: buffer };
  try {
    const res = await fetch(`${API_URL}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Device-Key': taxi.config.device_key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 401 || res.status === 422) {
      log(`[${taxi.name}] rejeté (${res.status}) : ${await res.text()}`);
      buffer.length = 0;
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (buffer.length > 1) log(`[${taxi.name}] ${buffer.length} points en attente renvoyés`);
    buffer.length = 0;
  } catch (e) {
    if (buffer.length === 1 || buffer.length % 12 === 0) log(`[${taxi.name}] API injoignable (${e.message}), ${buffer.length} point(s) en attente`);
  }
}

let clock = SIM_START ? SIM_START.getTime() : null;

async function loop(now = new Date()) {
  await Promise.all(taxis.map(async (taxi) => {
    const point = taxi.tick(now, TICK_SECONDS);
    if (point) await send(taxi, point);
  }));
}

log(`Simulateur TaxiWatch — ${taxis.length} taxis, API ${API_URL}, tick ${TICK_SECONDS}s${FORCE_SCENARIO ? `, scénario forcé : ${FORCE_SCENARIO}` : ''}`);
if (clock !== null) {
  log(`Rattrapage accéléré depuis ${SIM_START.toISOString()}…`);
  while (clock < Date.now()) {
    await loop(new Date(clock));
    clock += TICK_SECONDS * 1000;
    await new Promise((r) => setTimeout(r, 70)); // reste sous la limite de débit de l'API
  }
  log('Rattrapage terminé, passage en temps réel.');
}
setInterval(loop, TICK_SECONDS * 1000);
loop();
