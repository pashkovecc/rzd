import { mskTimestamp } from './time.js';

/**
 * Разворачивает компактное расписание в абсолютные отметки времени.
 * Проверяет, что поезд не «едет назад» и что время в расписании не противоречит себе.
 */
export function buildSchedule(journey) {
  const stops = journey.stops.map((stop, index) => ({
    ...stop,
    index,
    arrAt: stop.arr ? mskTimestamp(journey.departureDate, stop.day, stop.arr) : null,
    depAt: stop.dep ? mskTimestamp(journey.departureDate, stop.day, stop.dep) : null,
  }));

  stops.forEach((stop, index) => {
    if (stop.arrAt !== null && stop.depAt !== null && stop.depAt < stop.arrAt) {
      throw new Error(`Расписание: поезд уезжает раньше, чем приезжает — ${stop.name}`);
    }
    if (index === 0) return;
    const previous = stops[index - 1];
    const previousTime = previous.depAt ?? previous.arrAt;
    const currentTime = stop.arrAt ?? stop.depAt;
    if (previousTime !== null && currentTime !== null && currentTime < previousTime) {
      throw new Error(`Расписание: время идёт назад между ${previous.name} и ${stop.name}`);
    }
  });

  const startAt = stops[0].depAt;
  const endAt = stops[stops.length - 1].arrAt;
  if (startAt === null || endAt === null || endAt <= startAt) {
    throw new Error('Расписание: не удалось определить начало и конец поездки');
  }

  return { ...journey, stops, startAt, endAt, totalMs: endAt - startAt };
}

function eventAt(stop, at, now) {
  return { stop, at, inMs: at - now };
}

/**
 * Где поезд в момент now.
 * Фазы: before → moving ⇄ dwell → arrived.
 */
export function getState(schedule, now) {
  const { stops, startAt, endAt, totalMs } = schedule;
  const clamped = Math.min(Math.max(now, startAt), endAt);
  const progress = totalMs > 0 ? (clamped - startAt) / totalMs : 1;
  const base = {
    now,
    startAt,
    endAt,
    totalMs,
    progress,
    elapsedMs: clamped - startAt,
    remainingMs: endAt - clamped,
  };

  if (now < startAt) {
    return {
      ...base,
      phase: 'before',
      progress: 0,
      elapsedMs: 0,
      remainingMs: totalMs,
      nextDeparture: eventAt(stops[0], startAt, now),
    };
  }

  if (now >= endAt) {
    return {
      ...base,
      phase: 'arrived',
      progress: 1,
      elapsedMs: totalMs,
      remainingMs: 0,
      at: stops[stops.length - 1],
    };
  }

  for (let index = 0; index < stops.length; index += 1) {
    const stop = stops[index];
    if (stop.arrAt !== null && stop.depAt !== null && now >= stop.arrAt && now < stop.depAt) {
      const nextStop = stops[index + 1] ?? null;
      return {
        ...base,
        phase: 'dwell',
        at: stop,
        nextArrival: nextStop ? eventAt(nextStop, nextStop.arrAt, now) : null,
        nextDeparture: eventAt(stop, stop.depAt, now),
      };
    }

    const nextStop = stops[index + 1];
    if (
      nextStop &&
      stop.depAt !== null &&
      nextStop.arrAt !== null &&
      now >= stop.depAt &&
      now < nextStop.arrAt
    ) {
      return {
        ...base,
        phase: 'moving',
        from: stop,
        to: nextStop,
        nextArrival: eventAt(nextStop, nextStop.arrAt, now),
      };
    }
  }

  // Сюда попасть нельзя: последняя остановка обрабатывается веткой arrived.
  return { ...base, phase: 'arrived', progress: 1, at: stops[stops.length - 1] };
}

/** Статус строки в маршруте: passed | current | next | future. */
export function getStopStatus(stop, state) {
  if (state.phase === 'dwell' && state.at && state.at.index === stop.index) {
    return 'current';
  }
  if (state.nextArrival && state.nextArrival.stop.index === stop.index) {
    return 'next';
  }
  if (state.phase === 'before' && stop.index === 0) {
    return 'next';
  }
  const time = stop.depAt ?? stop.arrAt;
  return time !== null && time <= state.now ? 'passed' : 'future';
}
