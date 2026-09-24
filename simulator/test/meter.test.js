import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Meter, isNight } from '../src/meter.js';

const tariff = JSON.parse(readFileSync(new URL('../../shared/tariff.json', import.meta.url)));

test('tarif de jour : prise en charge + distance + attente', () => {
  const m = new Meter(tariff);
  m.start(new Date('2026-03-10T10:00:00Z'));
  m.accrue(4, 480, 30);   // 4 km roulés
  m.accrue(0, 120, 0);    // 2 min d'attente
  // 1,40 + 4 × 2,50 + 2 × 0,60 = 12,60
  assert.equal(m.fare, 12.6);
});

test('majoration de nuit +50 % et minimum de perception', () => {
  const m = new Meter(tariff);
  m.start(new Date('2026-03-10T22:30:00Z')); // 23h30 à Casablanca
  assert.equal(m.night, true);
  m.accrue(0.5, 60, 30);
  m.finalize();
  assert.equal(m.fare, 11.2); // 7,50 × 1,5 = 11,25 → affiché par pas de 0,10
});

test('plage de nuit 20:00–06:00', () => {
  assert.equal(isNight(new Date('2026-03-10T04:00:00Z'), tariff), true);  // 05:00 locale
  assert.equal(isNight(new Date('2026-03-10T12:00:00Z'), tariff), false);
});
