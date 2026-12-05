import test from 'node:test';
import assert from 'node:assert/strict';

import { classifyPresence, parsePresenceMessage, PRESENCE_WINDOWS } from '../src/lib/presence.js';

const now = Date.parse('2026-12-05T18:00:00.000Z');
const windows = PRESENCE_WINDOWS;

test('свежий сигнал — на связи', () => {
  const state = classifyPresence({ last: { kind: 'ping', time: now - 8_000 }, now, ...windows });
  assert.equal(state.level, 'online');
  assert.equal(state.ageMs, 8_000);
});

test('сигнал 12 минут назад — под вопросом', () => {
  const state = classifyPresence({ last: { kind: 'ping', time: now - 12 * 60_000 }, now, ...windows });
  assert.equal(state.level, 'stale');
});

test('сигнала нет 40 минут — похоже, без связи', () => {
  const state = classifyPresence({ last: { kind: 'ping', time: now - 40 * 60_000 }, now, ...windows });
  assert.equal(state.level, 'offline');
});

test('телефон свернул страницу — статус неизвестен', () => {
  const state = classifyPresence({ last: { kind: 'sleep', time: now - 2 * 60 * 60_000 }, now, ...windows });
  assert.equal(state.level, 'sleeping');
});

test('нет сообщений — нет данных', () => {
  assert.equal(classifyPresence({ last: null, now, ...windows }).level, 'unknown');
});

test('очень старое сообщение не считается', () => {
  const state = classifyPresence({ last: { kind: 'sleep', time: now - 30 * 60 * 60_000 }, now, ...windows });
  assert.equal(state.level, 'unknown');
});

test('будущее время не ломает классификатор', () => {
  const state = classifyPresence({ last: { kind: 'ping', time: now + 5_000 }, now, ...windows });
  assert.equal(state.level, 'online');
  assert.equal(state.ageMs, 0);
});

test('сообщения отсекаются по ключу поездки', () => {
  assert.equal(parsePresenceMessage('ping|089A-2026-12-05', '089A-2026-12-05'), 'ping');
  assert.equal(parsePresenceMessage('sleep|089A-2026-12-05', '089A-2026-12-05'), 'sleep');
  assert.equal(parsePresenceMessage('ping|089A-2027-01-01', '089A-2026-12-05'), null);
  assert.equal(parsePresenceMessage('ping', '089A-2026-12-05'), null);
  assert.equal(parsePresenceMessage('какой-то текст|089A-2026-12-05', '089A-2026-12-05'), null);
  assert.equal(parsePresenceMessage('ping|089A-2026-12-05'), 'ping');
});

