import { journey } from './data/journey.js';
import { coverage } from './data/coverage.js';
import { config } from './config.js';
import { buildSchedule, getState, getStopStatus } from './lib/tracker.js';
import { getForecast } from './lib/connectivity.js';
import { classifyPresence, createPresenceService, PRESENCE_WINDOWS } from './lib/presence.js';
import {
  formatClock,
  formatClockSeconds,
  formatDateRange,
  formatDayLabel,
  formatDayMonth,
  formatDuration,
  formatEta,
  formatRelative,
  parseMskDateTime,
  plural,
} from './lib/time.js';

const schedule = buildSchedule(journey);
const appEl = document.getElementById('app');
const clockEl = document.getElementById('clock');
const updatedEl = document.getElementById('updated');
const hintEl = document.getElementById('me-hint');

const params = new URLSearchParams(window.location.search);
const forcedAt = params.has('at') ? parseMskDateTime(params.get('at')) : null;
const demoPresence = params.get('presence');
const ME_KEY = 'rzd-089a:me';

const PRESENCE_DEMO_AGES = {
  online: 8_000,
  stale: 12 * 60_000,
  offline: 40 * 60_000,
  sleeping: 2 * 60 * 60_000,
};

let meMode = readMeMode();
let service = null;
let lastRenderAt = 0;
let lastPresenceLevel = '';
let lastForecastLevel = '';
let lastPhase = '';

if (params.get('me') !== null) {
  const url = new URL(window.location.href);
  url.searchParams.delete('me');
  window.history.replaceState(null, '', url);
}

function readMeMode() {
  const param = params.get('me');
  if (param === '1') {
    try {
      localStorage.setItem(ME_KEY, '1');
    } catch {
      /* приватный режим — работаем без запоминания */
    }
    return true;
  }
  if (param === '0') {
    try {
      localStorage.removeItem(ME_KEY);
    } catch {
      /* ignore */
    }
    return false;
  }
  try {
    return localStorage.getItem(ME_KEY) === '1';
  } catch {
    return false;
  }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value).replace(/[&<>"']/g, (character) => ESCAPES[character]);

const ICONS = {
  wifi: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 8.6a15.5 15.5 0 0 1 19 0"/><path d="M5.7 12a10.5 10.5 0 0 1 12.6 0"/><path d="M8.8 15.4a5.5 5.5 0 0 1 6.4 0"/><circle cx="12" cy="18.6" r="1.05" fill="currentColor" stroke="none"/></svg>`,
  wifiOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 8.6a15.5 15.5 0 0 1 19 0"/><path d="M5.7 12a10.5 10.5 0 0 1 12.6 0"/><path d="M8.8 15.4a5.5 5.5 0 0 1 6.4 0"/><circle cx="12" cy="18.6" r="1.05" fill="currentColor" stroke="none"/><path d="M3.4 3.4l17.2 17.2"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.4 14.2A8.6 8.6 0 1 1 9.8 3.6a7 7 0 0 0 10.6 10.6Z"/></svg>`,
  help: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M9.7 9.4a2.5 2.5 0 0 1 4.9.8c0 1.6-2.5 1.9-2.5 3.5"/><circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none"/></svg>`,
};

const FORECAST_TITLES = {
  good: 'Вероятно, связь есть',
  patchy: 'Связь может пропадать',
  poor: 'Вероятно, связи нет',
};

const FORECAST_LEVELS = {
  good: 'likely',
  patchy: 'maybe',
  poor: 'unlikely',
};

function forecastSub(forecast) {
  if (forecast.kind === 'leg') {
    return `перегон ${formatDuration(forecast.durationMs)} · ${forecast.note}`;
  }
  if (forecast.context === 'before') return `на вокзале · ${forecast.note}`;
  return `на станции · ${forecast.note}`;
}

function demoPresenceView(presence) {
  const label = 'состояние связи';
  switch (presence.level) {
    case 'stale':
      return {
        level: 'stale',
        label,
        icon: ICONS.wifi,
        title: 'Связь, возможно, пропала',
        sub: `последний сигнал ${formatRelative(presence.ageMs)}`,
      };
    case 'offline':
      return {
        level: 'offline',
        label,
        icon: ICONS.wifiOff,
        title: 'Похоже, связи нет',
        sub: `последний сигнал ${formatRelative(presence.ageMs)}`,
      };
    case 'sleeping':
      return {
        level: 'sleeping',
        label,
        icon: ICONS.moon,
        title: 'Связь не проверить',
        sub: `страница на его телефоне закрыта ${formatRelative(presence.ageMs)}`,
      };
    case 'error':
      return {
        level: 'error',
        label,
        icon: ICONS.help,
        title: 'Проверка не отвечает',
        sub: 'сервис проверки недоступен — остальное работает',
      };
    default:
      return {
        level: 'unknown',
        label,
        icon: ICONS.help,
        title: 'Связь пока неизвестна',
        sub: presence.error
          ? 'не удалось проверить — попробую ещё раз'
          : 'сигналов с его телефона ещё не было',
      };
  }
}

/**
 * Баннер связи. Приоритет:
 *   1) свежий сигнал с телефона — это факт;
 *   2) иначе — прогноз по текущему участку маршрута.
 * Старые/закрытые сигналы телефонного трекера прогноз не перебивают.
 */
function presenceView(presence, forecast) {
  if (demoPresence && presence.level !== 'online') {
    return demoPresenceView(presence);
  }

  if (presence.level === 'online') {
    return {
      level: 'online',
      label: 'по сигналу телефона',
      title: 'На связи',
      sub:
        presence.ageMs < 5_000
          ? 'сигнал только что · интернет работает'
          : `сигнал ${formatRelative(presence.ageMs)} · интернет работает`,
      icon: ICONS.wifi,
    };
  }

  return {
    level: FORECAST_LEVELS[forecast.level],
    label: 'прогноз по маршруту',
    title: FORECAST_TITLES[forecast.level],
    sub: forecastSub(forecast),
    icon: forecast.level === 'poor' ? ICONS.wifiOff : ICONS.wifi,
  };
}

function presenceMarkup(presence, forecast) {
  const view = presenceView(presence, forecast);
  return `
    <section class="presence" data-level="${view.level}">
      <span class="presence-icon">${view.icon}</span>
      <div class="presence-copy">
        <p class="presence-label">${esc(view.label)}</p>
        <p class="presence-title">${esc(view.title)}</p>
        <p class="presence-sub" id="presence-sub">${esc(view.sub)}</p>
      </div>
    </section>`;
}

function statusTitle(state) {
  switch (state.phase) {
    case 'before':
      return 'Поезд ещё не отправился';
    case 'moving':
      return `${state.from.name} → ${state.to.name}`;
    case 'dwell':
      return `Стоянка · ${state.at.name}`;
    default:
      return `Прибыл в ${journey.to.city}`;
  }
}

function statusSub(state) {
  switch (state.phase) {
    case 'before':
      return `Отправление ${formatDayMonth(state.startAt)} в ${formatClock(state.startAt)} — ${formatEta(state.startAt - state.now)}`;
    case 'moving': {
      const eta = state.nextArrival.at - state.now;
      return `${formatEta(eta)} · прибытие в ${formatClock(state.nextArrival.at)}`;
    }
    case 'dwell':
      return `Отправление ${formatEta(state.nextDeparture.at - state.now)} · в ${formatClock(state.nextDeparture.at)}`;
    default:
      return `Прибытие ${formatDayMonth(state.endAt)} в ${formatClock(state.endAt)} · ${formatDuration(state.totalMs)} в пути`;
  }
}

function statusElapsed(state) {
  if (state.phase === 'before') return `старт в ${formatClock(state.startAt)}`;
  if (state.phase === 'arrived') return `в пути ${formatDuration(state.totalMs)}`;
  return `${formatDuration(state.elapsedMs)} в пути`;
}

/**
 * Следующая станция — крупно, с маленьким статусом над названием.
 * Для стоянки, отправления и прибытия — просто название станции.
 */
function stationBlock(state) {
  if (state.phase === 'moving') {
    return `
      <h2 class="stations" aria-label="Следующая станция ${esc(state.to.name)}">
        <span class="station-label">следующая станция</span>
        <span class="station-next">${esc(state.to.name)}</span>
      </h2>`;
  }

  const name =
    state.phase === 'before' ? state.nextDeparture.stop.name : state.at.name;
  return `<h2 class="station-next station-single">${esc(name)}</h2>`;
}

function shortDuration(ms) {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days} д ${hours} ч`;
  if (hours > 0) return minutes > 0 ? `${hours} ч ${minutes} мин` : `${hours} ч`;
  return `${minutes} мин`;
}

function statusMarkup(state) {
  const percent = Math.round(state.progress * 100);
  const dot = Math.min(99.4, Math.max(0.6, state.progress * 100));
  const pill = {
    before: 'до отправления',
    moving: 'в пути',
    dwell: 'стоянка',
    arrived: 'прибыл',
  }[state.phase];

  return `
    <section class="card status">
      <div class="status-top">
        <span class="pill" data-phase="${state.phase}"><span class="pill-dot" aria-hidden="true"></span>${pill}</span>
        <span class="status-elapsed" id="status-elapsed">${esc(statusElapsed(state))}</span>
      </div>
      ${stationBlock(state)}
      <p class="status-sub" id="status-sub">${statusSub(state)}</p>
      <div class="progress">
        <div class="rail" role="progressbar" aria-label="Пройдено пути" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
          <span class="rail-fill" id="rail-fill" style="width:${percent}%"></span>
          <span class="rail-dot" id="rail-dot" style="left:${dot}%"></span>
        </div>
        <div class="rail-labels"><span>${formatClock(state.startAt)}</span><span>${formatClock(state.endAt)}</span></div>
      </div>
      <dl class="stats">
        <div class="stat"><dt>пройдено</dt><dd>${percent}%</dd></div>
        <div class="stat"><dt>осталось</dt><dd id="stat-remaining">${shortDuration(state.remainingMs)}</dd></div>
        <div class="stat"><dt>всего</dt><dd>${formatDuration(state.totalMs)}</dd></div>
      </dl>
      <button type="button" class="link-button" data-action="scroll-now">Показать на маршруте</button>
    </section>`;
}

function groupStopsByDay() {
  const groups = [];
  for (const stop of schedule.stops) {
    let group = groups[groups.length - 1];
    if (!group || group.day !== stop.day) {
      group = { day: stop.day, time: stop.arrAt ?? stop.depAt, stops: [] };
      groups.push(group);
    }
    group.stops.push(stop);
  }
  return groups;
}

function stopMeta(stop, state, { first, last, status }) {
  const parts = [];
  if (stop.station) parts.push(esc(stop.station));
  if (first) {
    parts.push('отправление');
  } else if (last) {
    parts.push('прибытие');
  } else {
    const dwellMinutes = Math.round((stop.depAt - stop.arrAt) / 60_000);
    parts.push(`стоянка ${dwellMinutes} мин${stop.technical ? ' · техническая' : ''}`);
  }
  if (status === 'next') {
    const etaAt = stop.arrAt !== null && stop.arrAt >= state.now ? stop.arrAt : stop.depAt;
    if (etaAt !== null) parts.push(formatEta(etaAt - state.now));
  }
  if (status === 'current' && stop.depAt !== null) {
    parts.push(`отправление ${formatEta(stop.depAt - state.now)}`);
  }
  return parts.join(' · ');
}

function stopMarkup(stop, state) {
  const status = getStopStatus(stop, state);
  const first = stop.index === 0;
  const last = stop.index === schedule.stops.length - 1;
  const time = first ? stop.depAt : stop.arrAt;
  const tech = stop.technical
    ? '<sup class="stop-tech" title="Техническая остановка" aria-label="техническая остановка">＊</sup>'
    : '';
  const flag =
    status === 'current'
      ? '<span class="stop-flag is-now">сейчас</span>'
      : status === 'next'
        ? `<span class="stop-flag">${first ? 'старт' : 'следующая'}</span>`
        : '';
  const now =
    status === 'current' || status === 'next' || (state.phase === 'arrived' && last)
      ? ' data-now="1"'
      : '';

  return `
    <li class="stop is-${status}"${now}>
      <span class="stop-time">${formatClock(time)}</span>
      <span class="stop-rail" aria-hidden="true"><span class="stop-dot"></span></span>
      <span class="stop-body">
        <span class="stop-name">${esc(stop.name)}${tech}${flag}</span>
        <span class="stop-meta">${stopMeta(stop, state, { first, last, status })}</span>
      </span>
    </li>`;
}

function timelineMarkup(state) {
  const intermediate = schedule.stops.length - 2;
  const days = groupStopsByDay()
    .map(
      (group) => `
        <section class="day">
          <h3 class="day-title">${formatDayLabel(group.time)}</h3>
          <ol class="stops">${group.stops.map((stop) => stopMarkup(stop, state)).join('')}</ol>
        </section>`,
    )
    .join('');

  return `
    <section class="card timeline-card">
      <div class="timeline-head">
        <h2 class="section-title">Маршрут</h2>
        <span class="timeline-count">${intermediate} ${plural(intermediate, ['остановка', 'остановки', 'остановок'])}</span>
      </div>
      ${days}
      <p class="footnote">＊ техническая остановка — поезд стоит, но выйти нельзя. Время московское.</p>
    </section>`;
}

function routeMarkup() {
  return `
    <section class="route">
      <p class="eyebrow">${formatDateRange(schedule.startAt, schedule.endAt)}</p>
      <h1 class="route-title">
        <span class="city">${journey.from.city}</span>
        <span class="city"><span class="route-arrow" aria-hidden="true">→</span>${journey.to.city}</span>
      </h1>
      <p class="route-sub">${journey.from.station} — ${journey.to.station} · ${formatDuration(schedule.totalMs)} в пути</p>
    </section>`;
}

function deviceBannerMarkup() {
  return `
    <div class="device-banner" role="status">
      <span class="device-dot" aria-hidden="true"></span>
      <span class="device-text">Трекер включён · сигнал каждые 45 секунд</span>
      <button type="button" class="device-stop" data-action="disable-me">выключить</button>
    </div>`;
}

function getPresence(wallNow) {
  if (demoPresence) {
    if (demoPresence === 'unknown') {
      return classifyPresence({ last: null, now: wallNow, ...PRESENCE_WINDOWS });
    }
    const age = PRESENCE_DEMO_AGES[demoPresence];
    if (age === undefined) {
      return { level: 'unknown', ageMs: null, last: null };
    }
    const kind = demoPresence === 'sleeping' ? 'sleep' : 'ping';
    return classifyPresence({
      last: { kind, time: wallNow - age },
      now: wallNow,
      ...PRESENCE_WINDOWS,
    });
  }

  if (!service) return { level: 'unknown', ageMs: null, last: null };
  const last = service.getLast();
  const error = service.getError();
  const result = classifyPresence({ last, now: wallNow, ...PRESENCE_WINDOWS });
  if (error && !last) {
    return { level: 'unknown', ageMs: null, last: null, error };
  }
  return result;
}

function render(state, presence, forecast, now) {
  const demoBanner = forcedAt
    ? `<div class="demo-banner">Демо-время: <b>${formatDayLabel(forcedAt)}, ${formatClock(forcedAt)}</b> · <a href="./">сбросить</a></div>`
    : '';

  appEl.innerHTML = `
    ${demoBanner}
    <div class="layout">
      <div class="layout-main">
        ${routeMarkup()}
        ${meMode ? deviceBannerMarkup() : ''}
        ${presenceMarkup(presence, forecast)}
        ${statusMarkup(state)}
      </div>
      <div class="layout-route">
        ${timelineMarkup(state)}
      </div>
    </div>`;

  clockEl.textContent = formatClockSeconds(now);
  if (updatedEl) updatedEl.textContent = `обновлено в ${formatClockSeconds(Date.now())} МСК`;

  const screenReaderStatus = document.getElementById('sr-status');
  if (screenReaderStatus) {
    screenReaderStatus.textContent = `${presenceView(presence, forecast).title}. ${statusTitle(state)}`;
  }

  lastRenderAt = Date.now();
  lastPresenceLevel = presence.level;
  lastForecastLevel = forecast.level;
  lastPhase = state.phase;
  syncMeUi();
}

function updateLive(state, presence, forecast, now) {
  clockEl.textContent = formatClockSeconds(now);

  const statusSubEl = document.getElementById('status-sub');
  if (statusSubEl) statusSubEl.innerHTML = statusSub(state);

  const statusElapsedEl = document.getElementById('status-elapsed');
  if (statusElapsedEl) statusElapsedEl.textContent = statusElapsed(state);

  const presenceSubEl = document.getElementById('presence-sub');
  if (presenceSubEl) presenceSubEl.textContent = presenceView(presence, forecast).sub;

  const remainingEl = document.getElementById('stat-remaining');
  if (remainingEl) remainingEl.textContent = shortDuration(state.remainingMs);

  const fill = document.getElementById('rail-fill');
  if (fill) fill.style.width = `${(state.progress * 100).toFixed(2)}%`;

  const dot = document.getElementById('rail-dot');
  if (dot) dot.style.left = `${Math.min(99.4, Math.max(0.6, state.progress * 100)).toFixed(2)}%`;
}

function tick(force = false) {
  const wallNow = Date.now();
  const now = forcedAt ?? wallNow;
  const state = getState(schedule, now);
  const presence = getPresence(wallNow);
  const forecast = getForecast(state, coverage);

  if (
    force ||
    presence.level !== lastPresenceLevel ||
    forecast.level !== lastForecastLevel ||
    state.phase !== lastPhase ||
    wallNow - lastRenderAt >= 15_000
  ) {
    render(state, presence, forecast, now);
  } else {
    updateLive(state, presence, forecast, now);
  }
}

function setMeMode(next) {
  meMode = next;
  try {
    if (next) localStorage.setItem(ME_KEY, '1');
    else localStorage.removeItem(ME_KEY);
  } catch {
    /* приватный режим — просто не запоминаем */
  }
  if (service) {
    if (next) service.startHeartbeat();
    else service.stopHeartbeat();
  }
  tick(true);
}

function syncMeUi() {
  const toggle = document.getElementById('me-toggle');
  if (toggle) {
    toggle.textContent = meMode
      ? 'Выключить трекер на этом телефоне'
      : 'Включить трекер на этом телефоне';
    toggle.classList.toggle('is-on', meMode);
  }
  if (hintEl) {
    hintEl.textContent = meMode
      ? 'Трекер включён: пока страница открыта, раз в 45 секунд уходит сигнал.'
      : 'Нажимай, только если это телефон пассажира.';
  }
}

function scrollToNow() {
  const target = document.querySelector('.stop[data-now="1"]');
  if (!target) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action } = button.dataset;
  if (action === 'toggle-me') setMeMode(!meMode);
  if (action === 'disable-me') setMeMode(false);
  if (action === 'scroll-now') scrollToNow();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick(true);
});

if (!demoPresence) {
  service = createPresenceService({
    ...config.presence,
    tripKey: `${journey.trainNumber}-${journey.departureDate}`,
    onChange: () => tick(),
  });
  service.startPolling();
  if (meMode) service.startHeartbeat();
}

syncMeUi();
tick(true);
setInterval(tick, 1000);
