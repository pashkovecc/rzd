// Время в проекте живёт в двух видах:
//   • unix-миллисекунды (UTC) — для расчётов;
//   • московское время (UTC+3, без перехода на летнее) — для людей.
// Поэтому все подписи форматируются через Intl с зоной Europe/Moscow:
// телефон может стоять в любом часовом поясе, а расписание останется московским.

export const MSK_OFFSET_MS = 3 * 60 * 60 * 1000;
export const MSK_TIME_ZONE = 'Europe/Moscow';

const clockFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MSK_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const clockSecondsFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MSK_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const dayFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MSK_TIME_ZONE,
  day: 'numeric',
  month: 'long',
  weekday: 'long',
});

const dayMonthFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MSK_TIME_ZONE,
  day: 'numeric',
  month: 'long',
});

const yearFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MSK_TIME_ZONE,
  year: 'numeric',
});

const datePartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MSK_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Московская дата/время (ЧЧ:ММ) → unix-миллисекунды. */
export function mskTimestamp(date, dayOffset, hhmm) {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = hhmm.split(':').map(Number);
  return Date.UTC(year, month - 1, day + dayOffset, hours, minutes) - MSK_OFFSET_MS;
}

/** «2026-12-05T20:15» или «2026-12-05 20:15» (московское) → unix-миллисекунды. */
export function parseMskDateTime(value) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/.exec(String(value).trim());
  if (!match) return null;
  const [, year, month, day, hours, minutes] = match;
  const time = mskTimestamp(`${year}-${month}-${day}`, 0, `${hours}:${minutes}`);
  return Number.isFinite(time) ? time : null;
}

export function formatClock(ms) {
  return clockFormatter.format(ms);
}

export function formatClockSeconds(ms) {
  return clockSecondsFormatter.format(ms);
}

function dayParts(ms) {
  const parts = dayFormatter.formatToParts(ms);
  const pick = (type) => parts.find((part) => part.type === type)?.value ?? '';
  return {
    day: pick('day'),
    month: pick('month'),
    year: yearFormatter.format(ms),
    weekday: pick('weekday'),
  };
}

export function formatDayLabel(ms) {
  const { day, month, weekday } = dayParts(ms);
  return `${day} ${month}, ${weekday}`;
}

export function formatDayMonth(ms) {
  return dayMonthFormatter.format(ms);
}

export function mskDateKey(ms) {
  const parts = datePartsFormatter.formatToParts(ms);
  const pick = (type) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

/** Диапазон дат поездки: «5–7 декабря 2026». */
export function formatDateRange(startMs, endMs) {
  const start = dayParts(startMs);
  const end = dayParts(endMs);
  if (start.month === end.month && start.year === end.year) {
    return `${start.day}–${end.day} ${start.month} ${start.year}`;
  }
  return `${start.day} ${start.month} — ${end.day} ${end.month} ${end.year}`;
}

export function plural(n, forms) {
  const abs = Math.abs(n) % 100;
  const tail = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (tail > 1 && tail < 5) return forms[1];
  if (tail === 1) return forms[0];
  return forms[2];
}

/**
 * Длительность словами: «45 мин», «5 ч 59 мин», «1 д 9 ч 43 мин».
 * days: true — показывать сутки (для «осталось»).
 */
export function formatDuration(ms, { days = false } = {}) {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  if (totalMinutes === 0) return 'меньше минуты';

  const minutes = totalMinutes % 60;

  if (days) {
    const dayCount = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    if (dayCount > 0) {
      if (hours === 0 && minutes === 0) return `${dayCount} д`;
      if (minutes === 0) return `${dayCount} д ${hours} ч`;
      return `${dayCount} д ${hours} ч ${minutes} мин`;
    }
  }

  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours > 0) return minutes > 0 ? `${totalHours} ч ${minutes} мин` : `${totalHours} ч`;
  return `${minutes} мин`;
}

/** «8 секунд назад», «12 минут назад», «2 часа назад». */
export function formatRelative(ms) {
  if (ms == null || !Number.isFinite(ms)) return '';
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 5) return 'только что';
  if (seconds < 60) {
    return `${seconds} ${plural(seconds, ['секунду', 'секунды', 'секунд'])} назад`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes} ${plural(minutes, ['минуту', 'минуты', 'минут'])} назад`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} ${plural(hours, ['час', 'часа', 'часов'])} назад`;
  }
  const days = Math.floor(hours / 24);
  return `${days} ${plural(days, ['день', 'дня', 'дней'])} назад`;
}

/** «через 15 мин» / «меньше чем через минуту». */
export function formatEta(ms) {
  if (ms < 60_000) return 'меньше чем через минуту';
  return `через ${formatDuration(ms)}`;
}
