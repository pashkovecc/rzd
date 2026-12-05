// Прогноз связи по текущему положению поезда.
// Ничего не знает про сеть: только смотрит, на каком перегоне или стоянке
// поезд, и берёт заранее размеченную оценку участка.

const LEVELS = new Set(['good', 'patchy', 'poor']);

function entryFor(table, stop) {
  const entry = table[stop.name];
  if (!entry) {
    throw new Error(`Нет оценки связи для станции «${stop.name}»`);
  }
  if (!LEVELS.has(entry.station)) {
    throw new Error(`Неизвестная оценка связи для станции «${stop.name}»`);
  }
  return entry;
}

/**
 * Возвращает { level, note, kind, durationMs, context } для текущего состояния.
 * kind: 'leg' — перегон, 'station' — стоянка/вокзал/прибытие.
 */
export function getForecast(state, table) {
  if (state.phase === 'moving') {
    const entry = entryFor(table, state.from);
    if (!LEVELS.has(entry.leg)) {
      throw new Error(`Неизвестная оценка перегона «${state.from.name} → ${state.to.name}»`);
    }
    return {
      level: entry.leg,
      note: entry.legNote,
      kind: 'leg',
      from: state.from,
      to: state.to,
      durationMs: state.nextArrival.at - state.from.depAt,
    };
  }

  if (state.phase === 'dwell') {
    const entry = entryFor(table, state.at);
    return {
      level: entry.station,
      note: entry.stationNote,
      kind: 'station',
      stop: state.at,
      context: 'station',
    };
  }

  if (state.phase === 'before') {
    const entry = entryFor(table, state.nextDeparture.stop);
    return {
      level: entry.station,
      note: entry.stationNote,
      kind: 'station',
      stop: state.nextDeparture.stop,
      context: 'before',
    };
  }

  const entry = entryFor(table, state.at);
  return {
    level: entry.station,
    note: entry.stationNote,
    kind: 'station',
    stop: state.at,
    context: 'station',
  };
}
