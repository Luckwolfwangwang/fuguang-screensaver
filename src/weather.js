'use strict';

/**
 * Weather for the screensaver, from Open-Meteo (free, no API key).
 * Everything that can be tested without a network lives in pure functions;
 * WeatherService only adds a memory + disk cache around them.
 */

const fs = require('fs');
const path = require('path');

const BASE_URL = 'https://api.open-meteo.com/v1/forecast';

// WMO weather interpretation codes -> the little glyph the scene paints.
const CODES = {
  0: { label: '晴', icon: 'clear' },
  1: { label: '大部晴', icon: 'mostly-clear' },
  2: { label: '局部多云', icon: 'partly-cloudy' },
  3: { label: '多云', icon: 'cloudy' },
  45: { label: '有雾', icon: 'fog' },
  48: { label: '雾凇', icon: 'fog' },
  51: { label: '小毛雨', icon: 'drizzle' },
  53: { label: '毛毛雨', icon: 'drizzle' },
  55: { label: '浓毛雨', icon: 'drizzle' },
  56: { label: '冻毛雨', icon: 'drizzle' },
  57: { label: '浓冻毛雨', icon: 'drizzle' },
  61: { label: '小雨', icon: 'rain' },
  63: { label: '中雨', icon: 'rain' },
  65: { label: '大雨', icon: 'rain' },
  66: { label: '冻雨', icon: 'rain' },
  67: { label: '强冻雨', icon: 'rain' },
  71: { label: '小雪', icon: 'snow' },
  73: { label: '中雪', icon: 'snow' },
  75: { label: '大雪', icon: 'snow' },
  77: { label: '米雪', icon: 'snow' },
  80: { label: '阵雨', icon: 'rain' },
  81: { label: '强阵雨', icon: 'rain' },
  82: { label: '暴阵雨', icon: 'rain' },
  85: { label: '阵雪', icon: 'snow' },
  86: { label: '强阵雪', icon: 'snow' },
  95: { label: '雷阵雨', icon: 'thunder' },
  96: { label: '雷暴冰雹', icon: 'thunder' },
  99: { label: '强雷暴冰雹', icon: 'thunder' },
};

const FALLBACK = { label: '多云', icon: 'cloudy' };

function codeInfo(code, isDay = true) {
  const entry = CODES[Number(code)] || FALLBACK;
  const night = isDay === false && (entry.icon === 'clear' || entry.icon === 'mostly-clear');
  return {
    label: entry.label,
    icon: entry.icon,
    night,
  };
}

function round(value) {
  if (!Number.isFinite(Number(value))) return null;
  return Math.round(Number(value));
}

function hourKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:00`;
}

function shortTime(iso) {
  const match = /T(\d{2}):(\d{2})/.exec(String(iso || ''));
  return match ? `${match[1]}:${match[2]}` : '';
}

/**
 * Next `count` hours starting at the hour of `now`.
 * Open-Meteo returns local-hour strings, so this is a plain string lookup.
 */
function hourlyWindow(hourly, now, count = 6) {
  const times = hourly && Array.isArray(hourly.time) ? hourly.time : [];
  const temps = hourly && Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
  const codes = hourly && Array.isArray(hourly.weather_code) ? hourly.weather_code : [];
  const nowKey = hourKey(now);
  let start = times.findIndex((time) => String(time) >= nowKey);
  if (start < 0) start = Math.max(0, times.length - count);
  const out = [];
  for (let index = start; index < times.length && out.length < count; index += 1) {
    const info = codeInfo(codes[index], true);
    out.push({
      time: shortTime(times[index]),
      temp: round(temps[index]),
      code: round(codes[index]),
      label: info.label,
      icon: info.icon,
    });
  }
  return out;
}

/** Chooses the daylight state from the sun times Open-Meteo gives us. */
function isDaylight(json, now) {
  const daily = json && json.daily ? json.daily : {};
  const sunrise = Array.isArray(daily.sunrise) ? daily.sunrise[0] : '';
  const sunset = Array.isArray(daily.sunset) ? daily.sunset[0] : '';
  const stamp = (iso) => {
    const match = /T(\d{2}):(\d{2})/.exec(String(iso || ''));
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const rise = stamp(sunrise);
  const set = stamp(sunset);
  const minute = now.getHours() * 60 + now.getMinutes();
  if (rise == null || set == null) return true;
  return minute >= rise && minute < set;
}

/** API JSON -> the small shape the renderer consumes. */
function normalize(json, now = new Date()) {
  if (!json || typeof json !== 'object' || !json.current) return null;
  const current = json.current;
  const daily = json.daily && typeof json.daily === 'object' ? json.daily : {};
  const isDay = current.is_day == null ? isDaylight(json, now) : Number(current.is_day) === 1;
  const info = codeInfo(current.weather_code, isDay);
  const high = Array.isArray(daily.temperature_2m_max) ? round(daily.temperature_2m_max[0]) : null;
  const low = Array.isArray(daily.temperature_2m_min) ? round(daily.temperature_2m_min[0]) : null;
  const sunrise = Array.isArray(daily.sunrise) ? String(daily.sunrise[0] || '') : '';
  const sunset = Array.isArray(daily.sunset) ? String(daily.sunset[0] || '') : '';
  return {
    temp: round(current.temperature_2m),
    feels: round(current.apparent_temperature),
    code: round(current.weather_code),
    label: info.label,
    icon: info.icon,
    night: info.night,
    isDay,
    high,
    low,
    sunrise: shortTime(sunrise),
    sunset: shortTime(sunset),
    hourly: hourlyWindow(json.hourly, now, 6),
    updatedAt: new Date().toISOString(),
  };
}

function buildUrl({ lat, lon, timezone = 'auto' }) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'temperature_2m,apparent_temperature,weather_code,is_day',
    hourly: 'temperature_2m,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset',
    timezone,
    forecast_days: '2',
  });
  return `${BASE_URL}?${params.toString()}`;
}

/**
 * Network + cache. The screensaver never blocks on the network: after a
 * failure it keeps showing the previous reading (marked stale) instead of an
 * empty card.
 */
class WeatherService {
  constructor(options = {}) {
    this.cacheFile = options.cacheFile || '';
    this.ttl = Number(options.ttl) > 0 ? Number(options.ttl) : 20 * 60 * 1000;
    this.timeout = Number(options.timeout) > 0 ? Number(options.timeout) : 8000;
    this.fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this.memory = null;
    this.now = options.now || (() => new Date());
    this.nowMs = options.nowMs || (() => Date.now());
    this.memoryKey = '';
  }

  static locationKey(lat, lon) {
    return `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;
  }

  readDisk() {
    if (!this.cacheFile) return null;
    try {
      const raw = fs.readFileSync(this.cacheFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.data || !parsed.key) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  writeDisk(entry) {
    if (!this.cacheFile) return;
    try {
      fs.mkdirSync(path.dirname(this.cacheFile), { recursive: true });
      fs.writeFileSync(this.cacheFile, JSON.stringify(entry), 'utf8');
    } catch {
      /* a read-only profile must still show weather */
    }
  }

  async fetchOnce(lat, lon) {
    if (!this.fetchImpl) throw new Error('当前环境没有可用的网络请求');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);
    try {
      const response = await this.fetchImpl(buildUrl({ lat, lon }), {
        signal: controller.signal,
        headers: { 'user-agent': 'FuguangScreensaver/1.0 (personal project)' },
      });
      if (!response || !response.ok) {
        throw new Error(`天气服务返回 ${response ? response.status : '空响应'}`);
      }
      const json = await response.json();
      const data = normalize(json, this.now());
      if (!data) throw new Error('天气数据不完整');
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * @returns {Promise<{ok:boolean, data?:object, stale?:boolean, cached?:boolean, error?:string}>}
   */
  async get({ lat, lon }) {
    const key = WeatherService.locationKey(lat, lon);
    const nowMs = this.nowMs();
    const fresh = (entry) => entry && entry.key === key && nowMs - entry.savedAt < this.ttl;

    if (this.memory && fresh(this.memory)) {
      return { ok: true, data: this.memory.data, cached: true };
    }
    if (this.memory && this.memory.key !== key) this.memory = null;

    const disk = this.readDisk();
    if (disk && fresh(disk)) {
      this.memory = disk;
      return { ok: true, data: disk.data, cached: true };
    }

    try {
      const data = await this.fetchOnce(lat, lon);
      const entry = { key, savedAt: nowMs, data };
      this.memory = entry;
      this.writeDisk(entry);
      return { ok: true, data };
    } catch (error) {
      const fallback = this.memory || (disk && disk.key === key ? disk : null);
      const message = error && error.message ? error.message : '天气获取失败';
      if (fallback) {
        this.memory = fallback;
        return { ok: true, data: fallback.data, stale: true, cached: true, error: message };
      }
      return { ok: false, error: message };
    }
  }
}

const DEMO_WEATHER = {
  temp: 6,
  feels: 3,
  code: 1,
  label: '大部晴',
  icon: 'mostly-clear',
  night: false,
  isDay: true,
  high: 12,
  low: -1,
  sunrise: '07:12',
  sunset: '16:52',
  hourly: [
    { time: '16:00', temp: 6, code: 1, label: '大部晴', icon: 'mostly-clear' },
    { time: '17:00', temp: 5, code: 1, label: '大部晴', icon: 'mostly-clear' },
    { time: '18:00', temp: 4, code: 3, label: '多云', icon: 'cloudy' },
    { time: '19:00', temp: 3, code: 3, label: '多云', icon: 'cloudy' },
    { time: '20:00', temp: 2, code: 0, label: '晴', icon: 'clear' },
    { time: '21:00', temp: 1, code: 0, label: '晴', icon: 'clear' },
  ],
  updatedAt: new Date().toISOString(),
};

module.exports = {
  CODES,
  BASE_URL,
  codeInfo,
  hourlyWindow,
  isDaylight,
  normalize,
  buildUrl,
  WeatherService,
  DEMO_WEATHER,
};
