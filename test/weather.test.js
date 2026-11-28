'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const W = require('../src/weather');

const NOW = new Date(2026, 10, 28, 9, 41, 0);

function apiJson() {
  return {
    latitude: 39.98,
    longitude: 116.32,
    timezone: 'Asia/Shanghai',
    current: {
      time: '2026-11-28T09:30',
      temperature_2m: 6.4,
      apparent_temperature: 3.1,
      weather_code: 1,
      is_day: 1,
    },
    daily: {
      weather_code: [1, 3],
      temperature_2m_max: [12.4, 9.1],
      temperature_2m_min: [-1.2, -2.4],
      sunrise: ['2026-11-28T07:12', '2026-11-29T07:13'],
      sunset: ['2026-11-28T16:52', '2026-11-29T16:52'],
    },
    hourly: {
      time: [
        '2026-11-28T08:00', '2026-11-28T09:00', '2026-11-28T10:00',
        '2026-11-28T11:00', '2026-11-28T12:00', '2026-11-28T13:00',
        '2026-11-28T14:00',
      ],
      temperature_2m: [5.1, 5.8, 6.6, 8.0, 9.4, 10.2, 10.8],
      weather_code: [1, 1, 2, 2, 3, 3, 0],
    },
  };
}

test('codeInfo maps WMO codes and switches clear skies at night', () => {
  assert.deepEqual(W.codeInfo(0, true), { label: '晴', icon: 'clear', night: false });
  assert.deepEqual(W.codeInfo(0, false), { label: '晴', icon: 'clear', night: true });
  assert.equal(W.codeInfo(61).icon, 'rain');
  assert.equal(W.codeInfo(71).icon, 'snow');
  assert.equal(W.codeInfo(95).icon, 'thunder');
  assert.equal(W.codeInfo(45).icon, 'fog');
  assert.equal(W.codeInfo(999).icon, 'cloudy');
});

test('hourlyWindow starts at the current hour', () => {
  const hours = W.hourlyWindow(apiJson().hourly, NOW, 4);
  assert.equal(hours.length, 4);
  assert.deepEqual(hours.map((hour) => hour.time), ['09:00', '10:00', '11:00', '12:00']);
  assert.equal(hours[0].temp, 6);
  assert.equal(hours[1].icon, 'partly-cloudy');
});

test('normalize folds an API payload into the small scene shape', () => {
  const data = W.normalize(apiJson(), NOW);
  assert.equal(data.temp, 6);
  assert.equal(data.feels, 3);
  assert.equal(data.high, 12);
  assert.equal(data.low, -1);
  assert.equal(data.label, '大部晴');
  assert.equal(data.icon, 'mostly-clear');
  assert.equal(data.night, false);
  assert.equal(data.sunrise, '07:12');
  assert.equal(data.sunset, '16:52');
  assert.equal(data.hourly.length, 6);
  assert.match(data.updatedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(W.normalize(null), null);
  assert.equal(W.normalize({}), null);
});

test('buildUrl carries the coordinates and the needed fields', () => {
  const url = W.buildUrl({ lat: 39.9836, lon: 116.3165 });
  assert.match(url, /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?/);
  assert.match(url, /latitude=39.9836/);
  assert.match(url, /longitude=116\.3165/);
  assert.match(url, /current=temperature_2m/);
  assert.match(url, /hourly=temperature_2m%2Cweather_code/);
  assert.match(url, /timezone=auto/);
});

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return payload;
    },
  };
}

test('WeatherService caches a good response and falls back to it offline', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuguang-weather-'));
  const cacheFile = path.join(dir, 'weather-cache.json');
  let calls = 0;
  let mode = 'online';
  const fetchImpl = async () => {
    calls += 1;
    if (mode === 'offline') throw new Error('network down');
    return jsonResponse(apiJson());
  };

  const service = new W.WeatherService({ cacheFile, fetchImpl, now: () => NOW });
  const first = await service.get({ lat: 39.9836, lon: 116.3165 });
  assert.equal(first.ok, true);
  assert.equal(first.cached, undefined);
  assert.equal(calls, 1);
  assert.ok(fs.existsSync(cacheFile));

  // fresh memory cache: no second request
  const second = await service.get({ lat: 39.9836, lon: 116.3165 });
  assert.equal(second.ok, true);
  assert.equal(second.cached, true);
  assert.equal(calls, 1);

  // a fresh service instance still reads the disk cache
  const other = new W.WeatherService({ cacheFile, fetchImpl, now: () => NOW });
  const third = await other.get({ lat: 39.9836, lon: 116.3165 });
  assert.equal(third.ok, true);
  assert.equal(third.cached, true);
  assert.equal(calls, 1);

  // expiry forces a request; a failure then keeps the stale reading
  const later = Date.now() + 21 * 60 * 1000;
  const expired = new W.WeatherService({ cacheFile, fetchImpl, now: () => NOW, nowMs: () => later });
  mode = 'offline';
  const fourth = await expired.get({ lat: 39.9836, lon: 116.3165 });
  assert.equal(fourth.ok, true);
  assert.equal(fourth.stale, true);
  assert.match(fourth.error, /network down/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('WeatherService reports an error when there is nothing cached', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuguang-weather-'));
  const service = new W.WeatherService({
    cacheFile: path.join(dir, 'weather-cache.json'),
    fetchImpl: async () => jsonResponse({}, 500),
    now: () => NOW,
  });
  const result = await service.get({ lat: 31.23, lon: 121.47 });
  assert.equal(result.ok, false);
  assert.match(result.error, /500/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('demo weather keeps the scene deterministic for screenshots', () => {
  assert.ok(W.DEMO_WEATHER.hourly.length >= 4);
  assert.equal(typeof W.DEMO_WEATHER.temp, 'number');
  assert.equal(W.DEMO_WEATHER.icon, 'mostly-clear');
});
