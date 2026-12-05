import test from 'node:test';
import assert from 'node:assert/strict';

import { journey } from '../src/data/journey.js';
import { coverage } from '../src/data/coverage.js';
import { buildSchedule, getState } from '../src/lib/tracker.js';
import { getForecast } from '../src/lib/connectivity.js';
import { mskTimestamp } from '../src/lib/time.js';

const schedule = buildSchedule(journey);
const at = (date, time) => mskTimestamp(date, 0, time);
const forecastAt = (date, time) => getForecast(getState(schedule, at(date, time)), coverage);

const LEVEL = /^(good|patchy|poor)$/;

test('у каждой станции есть прогноз покрытия', () => {
  for (const stop of schedule.stops) {
    const entry = coverage[stop.name];
    assert.ok(entry, `нет прогноза для «${stop.name}»`);
    assert.match(entry.station, LEVEL);
    assert.ok(entry.stationNote.length > 2);
  }
});

test('у каждого перегона есть прогноз покрытия', () => {
  for (let index = 0; index < schedule.stops.length - 1; index += 1) {
    const stop = schedule.stops[index];
    const entry = coverage[stop.name];
    assert.match(entry.leg, LEVEL, `нет прогноза перегона от «${stop.name}»`);
    assert.ok(entry.legNote.length > 2);
  }
  assert.equal(coverage['Волгоград-1'].leg, null);
});

test('перегон Петербург — Рябово: связь, скорее всего, есть', () => {
  const forecast = forecastAt('2026-12-05', '21:00');
  assert.equal(forecast.kind, 'leg');
  assert.equal(forecast.level, 'good');
  assert.equal(forecast.durationMs, 61 * 60_000);
  assert.equal(forecast.from.name, 'Санкт-Петербург');
  assert.equal(forecast.to.name, 'Рябово');
});

test('стоянка в Рябово: связь может пропадать', () => {
  const forecast = forecastAt('2026-12-05', '21:20');
  assert.equal(forecast.kind, 'station');
  assert.equal(forecast.level, 'patchy');
  assert.equal(forecast.stop.name, 'Рябово');
});

test('стоянка в Москве: связь есть', () => {
  const forecast = forecastAt('2026-12-06', '05:15');
  assert.equal(forecast.level, 'good');
  assert.equal(forecast.stop.name, 'Москва');
});

test('степной перегон Филоново — Себряково: связи, скорее всего, нет', () => {
  const forecast = forecastAt('2026-12-07', '00:30');
  assert.equal(forecast.kind, 'leg');
  assert.equal(forecast.level, 'poor');
  assert.equal(forecast.from.name, 'Филоново');
  assert.equal(forecast.to.name, 'Себряково');
  assert.match(forecast.note, /степь/);
});

test('до отправления прогноз для вокзала', () => {
  const forecast = forecastAt('2026-12-05', '19:00');
  assert.equal(forecast.context, 'before');
  assert.equal(forecast.stop.name, 'Санкт-Петербург');
  assert.equal(forecast.level, 'good');
});

test('после прибытия прогноз для Волгограда', () => {
  const forecast = forecastAt('2026-12-07', '05:10');
  assert.equal(forecast.context, 'station');
  assert.equal(forecast.stop.name, 'Волгоград-1');
  assert.equal(forecast.level, 'good');
});

test('неизвестная станция — понятная ошибка', () => {
  assert.throws(
    () => getForecast({ phase: 'dwell', at: { name: 'Неизвестная' } }, coverage),
    /Нет оценки связи/,
  );
});
