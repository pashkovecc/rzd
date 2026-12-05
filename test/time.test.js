import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatClock,
  formatClockSeconds,
  formatDateRange,
  formatDayLabel,
  formatDayMonth,
  formatDuration,
  formatEta,
  formatRelative,
  mskDateKey,
  mskTimestamp,
  parseMskDateTime,
  plural,
} from '../src/lib/time.js';

const time = (date, hhmm) => mskTimestamp(date, 0, hhmm);

test('московское время не зависит от пояса устройства', () => {
  assert.equal(formatClock(time('2026-12-05', '21:00')), '21:00');
  assert.equal(formatClockSeconds(time('2027-01-01', '00:05')), '00:05:00');
});

test('даты и дни недели', () => {
  assert.equal(formatDayLabel(time('2026-12-05', '20:15')), '5 декабря, суббота');
  assert.equal(formatDayLabel(time('2026-12-07', '04:58')), '7 декабря, понедельник');
  assert.equal(formatDayMonth(time('2026-12-06', '12:00')), '6 декабря');
  assert.equal(formatDateRange(time('2026-12-05', '20:15'), time('2026-12-07', '04:58')), '5–7 декабря 2026');
  assert.equal(mskDateKey(time('2026-12-05', '23:59')), '2026-12-05');
  assert.equal(mskDateKey(time('2026-12-06', '00:01')), '2026-12-06');
});

test('разбор времени из адресной строки', () => {
  assert.equal(parseMskDateTime('2026-12-06T10:30'), time('2026-12-06', '10:30'));
  assert.equal(parseMskDateTime('2026-12-06 10:30'), time('2026-12-06', '10:30'));
  assert.equal(parseMskDateTime('2026-12-06'), null);
  assert.equal(parseMskDateTime('вчера'), null);
});

test('длительности словами', () => {
  assert.equal(formatDuration(45 * 60_000), '45 мин');
  assert.equal(formatDuration(32 * 60 * 60_000 + 43 * 60_000), '32 ч 43 мин');
  assert.equal(
    formatDuration(32 * 60 * 60_000 + 43 * 60_000, { days: true }),
    '1 д 8 ч 43 мин',
  );
  assert.equal(formatDuration(60_000), '1 мин');
  assert.equal(formatDuration(30_000), 'меньше минуты');
  assert.equal(formatEta(15 * 60_000), 'через 15 мин');
});

test('относительное время', () => {
  assert.equal(formatRelative(8_000), '8 секунд назад');
  assert.equal(formatRelative(60_000), '1 минуту назад');
  assert.equal(formatRelative(12 * 60_000), '12 минут назад');
  assert.equal(formatRelative(2 * 60 * 60_000), '2 часа назад');
  assert.equal(formatRelative(2_000), 'только что');
});

test('русские склонения', () => {
  const forms = ['остановка', 'остановки', 'остановок'];
  assert.equal(plural(1, forms), 'остановка');
  assert.equal(plural(2, forms), 'остановки');
  assert.equal(plural(5, forms), 'остановок');
  assert.equal(plural(35, forms), 'остановок');
  assert.equal(plural(41, forms), 'остановка');
});
