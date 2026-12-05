// Статус связи пассажира.
//
// Идея простая и честная: пока на телефоне пассажира открыта страница, он раз
// в 45 секунд отправляет короткий «пинг» в публичный канал ntfy.sh. Страница
// девушки читает последнее сообщение канала и по его возрасту делает вывод:
//   online   — сигнал только что;
//   stale    — сигнал был недавно, но уже давно;
//   offline  — сигнала нет дольше 20 минут;
//   sleeping — телефон закрыл страницу (пришёл «sleep»), статус неизвестен.
// Если пассажир не включал трекер, данных нет вовсе — так и показываем.

export const PRESENCE_WINDOWS = {
  onlineWindowMs: 5 * 60_000,
  staleWindowMs: 20 * 60_000,
  maxAgeMs: 24 * 60 * 60_000,
};

/**
 * Разбирает тело сигнала. Формат: «ping|<ключ поездки>» или «sleep|<ключ>».
 * Ключ отсекает сообщения от прошлых поездок и случайный мусор в канале.
 */
export function parsePresenceMessage(body, tripKey = null) {
  if (typeof body !== 'string') return null;
  const [kind, key] = body.split('|');
  if (tripKey && key !== tripKey) return null;
  return kind === 'ping' || kind === 'sleep' ? kind : null;
}

export function classifyPresence({
  last,
  now,
  onlineWindowMs = PRESENCE_WINDOWS.onlineWindowMs,
  staleWindowMs = PRESENCE_WINDOWS.staleWindowMs,
  maxAgeMs = PRESENCE_WINDOWS.maxAgeMs,
}) {
  if (!last || !Number.isFinite(last.time)) {
    return { level: 'unknown', ageMs: null, last: null };
  }
  const ageMs = Math.max(0, now - last.time);
  if (ageMs > maxAgeMs) {
    return { level: 'unknown', ageMs, last: null };
  }
  if (last.kind === 'sleep') {
    return { level: 'sleeping', ageMs, last };
  }
  if (ageMs <= onlineWindowMs) {
    return { level: 'online', ageMs, last };
  }
  if (ageMs <= staleWindowMs) {
    return { level: 'stale', ageMs, last };
  }
  return { level: 'offline', ageMs, last };
}

/**
 * Сетевой клиент присутствия. Ничего не рисует — только публикует и читает.
 */
export function createPresenceService({
  baseUrl,
  topic,
  tripKey = null,
  pingIntervalMs = 45_000,
  pollIntervalMs = 20_000,
  fetchImpl = (...args) => globalThis.fetch(...args),
  beacon = (url, body) => globalThis.navigator?.sendBeacon?.(url, body) ?? false,
  onChange = () => {},
} = {}) {
  const topicUrl = `${String(baseUrl).replace(/\/+$/, '')}/${encodeURIComponent(topic)}`;
  const browser = typeof document !== 'undefined';
  const messageBody = (kind) => (tripKey ? `${kind}|${tripKey}` : kind);

  let last = null;
  let error = null;
  let pingTimer = null;
  let pollTimer = null;
  let polling = false;
  let lastSleepAt = 0;

  const notify = () => {
    try {
      onChange();
    } catch {
      /* обработчик не должен ломать сервис */
    }
  };

  async function request(url, init) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), 12_000) : null;
    try {
      return await fetchImpl(url, { ...init, signal: controller?.signal });
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  async function publish(kind) {
    try {
      const response = await request(topicUrl, {
        method: 'POST',
        body: messageBody(kind),
        cache: 'no-store',
        keepalive: true,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      error = null;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
    notify();
  }

  async function poll() {
    if (!polling) return;
    try {
      const response = await request(`${topicUrl}/json?poll=1&since=latest`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          continue;
        }
        if (message.event !== 'message' || typeof message.time !== 'number') continue;
        const kind = parsePresenceMessage(message.message, tripKey);
        if (!kind) continue;
        const time = message.time * 1000;
        if (last && time < last.time) continue;
        last = { kind, time };
      }
      error = null;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
    notify();
  }

  function schedulePoll() {
    if (!polling) return;
    pollTimer = setTimeout(async () => {
      if (browser && document.hidden) {
        schedulePoll();
        return;
      }
      await poll();
      schedulePoll();
    }, pollIntervalMs);
  }

  function onVisibilityChange() {
    if (!browser || document.hidden || !polling) return;
    clearTimeout(pollTimer);
    poll().finally(schedulePoll);
  }

  function sendSleep() {
    // visibilitychange и pagehide часто приходят парой — не дублируем сообщение.
    const now = Date.now();
    if (now - lastSleepAt < 3_000) return;
    lastSleepAt = now;

    let sent = false;
    try {
      sent = beacon(topicUrl, messageBody('sleep'));
    } catch {
      sent = false;
    }
    if (!sent) publish('sleep');
  }

  function onHeartbeatVisibility() {
    if (document.hidden) sendSleep();
    else publish('ping');
  }

  function onPageHide() {
    sendSleep();
  }

  function startPolling() {
    if (polling) return;
    polling = true;
    poll().finally(schedulePoll);
    if (browser) document.addEventListener('visibilitychange', onVisibilityChange);
  }

  function stopPolling() {
    polling = false;
    clearTimeout(pollTimer);
    if (browser) document.removeEventListener('visibilitychange', onVisibilityChange);
  }

  function startHeartbeat() {
    if (!browser || pingTimer) return;
    publish('ping');
    pingTimer = setInterval(() => {
      if (!document.hidden) publish('ping');
    }, pingIntervalMs);
    document.addEventListener('visibilitychange', onHeartbeatVisibility);
    window.addEventListener('pagehide', onPageHide);
  }

  function stopHeartbeat({ announce = true } = {}) {
    if (!pingTimer) return;
    clearInterval(pingTimer);
    pingTimer = null;
    document.removeEventListener('visibilitychange', onHeartbeatVisibility);
    window.removeEventListener('pagehide', onPageHide);
    if (announce) sendSleep();
  }

  return {
    topicUrl,
    startPolling,
    stopPolling,
    startHeartbeat,
    stopHeartbeat,
    isHeartbeatOn: () => pingTimer !== null,
    getLast: () => last,
    getError: () => error,
    poll,
  };
}
