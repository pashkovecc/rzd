import test from 'node:test';
import assert from 'node:assert/strict';

import { journey } from '../src/data/journey.js';
import { buildSchedule, getState, getStopStatus } from '../src/lib/tracker.js';
import { mskTimestamp } from '../src/lib/time.js';

const schedule = buildSchedule(journey);
const at = (date, time) => mskTimestamp(date, 0, time);

test('расписание: 37 станций, 35 промежуточных остановок', () => {
  assert.equal(schedule.stops.length, 37);
  assert.equal(schedule.stops.length - 2, 35);
});

test('расписание: отправление 5 декабря в 20:15, прибытие 7 декабря в 04:58', () => {
  assert.equal(schedule.startAt, Date.parse('2026-12-05T17:15:00.000Z'));
  assert.equal(schedule.endAt, Date.parse('2026-12-07T01:58:00.000Z'));
  assert.equal(schedule.totalMs, 32 * 60 * 60 * 1000 + 43 * 60 * 1000);
});

test('до отправления', () => {
  const state = getState(schedule, at('2026-12-05', '19:00'));
  assert.equal(state.phase, 'before');
  assert.equal(state.progress, 0);
  assert.equal(state.remainingMs, schedule.totalMs);
  assert.equal(state.nextDeparture.stop.name, 'Санкт-Петербург');
});

test('в пути между Петербургом и Рябово в 21:00', () => {
  const state = getState(schedule, at('2026-12-05', '21:00'));
  assert.equal(state.phase, 'moving');
  assert.equal(state.from.name, 'Санкт-Петербург');
  assert.equal(state.to.name, 'Рябово');
  assert.equal(state.elapsedMs, 45 * 60 * 1000);
  assert.ok(state.progress > 0.022 && state.progress < 0.023);
  assert.equal(state.nextArrival.at, at('2026-12-05', '21:16'));
});

test('стоянка в Рябово в 21:20', () => {
  const state = getState(schedule, at('2026-12-05', '21:20'));
  assert.equal(state.phase, 'dwell');
  assert.equal(state.at.name, 'Рябово');
  assert.equal(state.nextDeparture.at, at('2026-12-05', '21:39'));
  assert.equal(state.nextArrival.stop.name, 'Чудово-Московское');
});

test('после стоянки — снова в пути', () => {
  const state = getState(schedule, at('2026-12-05', '21:45'));
  assert.equal(state.phase, 'moving');
  assert.equal(state.from.name, 'Рябово');
  assert.equal(state.to.name, 'Чудово-Московское');
});

test('стоянка в Москве на Восточном вокзале', () => {
  const state = getState(schedule, at('2026-12-06', '05:15'));
  assert.equal(state.phase, 'dwell');
  assert.equal(state.at.name, 'Москва');
  assert.equal(state.at.station, 'Восточный вокзал');
  assert.equal(state.nextDeparture.at, at('2026-12-06', '05:25'));
});

test('после прибытия', () => {
  const state = getState(schedule, at('2026-12-07', '04:58'));
  assert.equal(state.phase, 'arrived');
  assert.equal(state.progress, 1);
  assert.equal(state.remainingMs, 0);
  assert.equal(state.at.name, 'Волгоград-1');
});

test('прогресс не убывает и остаётся в границах', () => {
  let previous = -1;
  for (let minute = 0; minute <= 32 * 60 + 43; minute += 7) {
    const state = getState(schedule, schedule.startAt + minute * 60_000);
    assert.ok(state.progress >= 0 && state.progress <= 1);
    assert.ok(state.progress >= previous - 1e-9);
    previous = state.progress;
  }
});

test('статусы остановок для 21:00', () => {
  const state = getState(schedule, at('2026-12-05', '21:00'));
  assert.equal(getStopStatus(schedule.stops[0], state), 'passed');
  assert.equal(getStopStatus(schedule.stops[1], state), 'next');
  assert.equal(getStopStatus(schedule.stops[2], state), 'future');
});

test('статусы остановок на стоянке в Рябово', () => {
  const state = getState(schedule, at('2026-12-05', '21:20'));
  assert.equal(getStopStatus(schedule.stops[1], state), 'current');
  assert.equal(getStopStatus(schedule.stops[2], state), 'next');
});

test('сломанное расписание не проходит проверку', () => {
  const broken = {
    ...journey,
    stops: [
      { name: 'A', day: 0, arr: null, dep: '20:00' },
      { name: 'B', day: 0, arr: '19:00', dep: '19:10' },
    ],
  };
  assert.throws(() => buildSchedule(broken), /время идёт назад/);
});
