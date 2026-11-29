'use strict';

/**
 * Settings for the screensaver. Kept deliberately small and plain JSON so the
 * file can be edited by hand if something goes wrong.
 */

const fs = require('fs');
const path = require('path');

// 中关村, 海淀区, 北京市 - the default location picked for this machine.
const DEFAULT_CITY = {
  name: '北京·中关村',
  lat: 39.9836,
  lon: 116.3165,
};

const CITY_PRESETS = [
  { name: '北京·中关村', lat: 39.9836, lon: 116.3165 },
  { name: '北京·天安门', lat: 39.9087, lon: 116.3975 },
  { name: '上海·人民广场', lat: 31.2304, lon: 121.4737 },
  { name: '广州·天河', lat: 23.1291, lon: 113.2644 },
  { name: '深圳·福田', lat: 22.5411, lon: 114.054 },
  { name: '杭州·西湖', lat: 30.2464, lon: 120.1546 },
  { name: '南京·新街口', lat: 32.0415, lon: 118.7785 },
  { name: '天津·和平', lat: 39.1176, lon: 117.1958 },
  { name: '武汉·江汉', lat: 30.5928, lon: 114.3055 },
  { name: '成都·锦江', lat: 30.6572, lon: 104.0668 },
  { name: '西安·碑林', lat: 34.2583, lon: 108.9286 },
  { name: '重庆·渝中', lat: 29.563, lon: 106.5516 },
  { name: '苏州·姑苏', lat: 31.299, lon: 120.6195 },
  { name: '长春·朝阳', lat: 43.8171, lon: 125.3235 },
  { name: '哈尔滨·南岗', lat: 45.7604, lon: 126.6427 },
  { name: '昆明·五华', lat: 25.0437, lon: 102.7041 },
];

const DEFAULTS = {
  version: 1,
  city: { ...DEFAULT_CITY },
  idleMinutes: 5,
  primaryOnly: false,
  showWeather: true,
  showSchedule: true,
  showTasks: true,
  showHabits: true,
  showSeconds: true,
  reduceMotion: false,
  dimFactor: 0.86,
  planEnd: '22:00',
  defaultTaskMinutes: 30,
  startAtLogin: false,
  screensaverInstalled: false,
  paused: false,
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

/** Out-of-range coordinates fall back to the default instead of sliding to a pole. */
function coordinate(value, limit, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number) || Math.abs(number) > limit) return fallback;
  return Math.round(number * 10000) / 10000;
}

function sanitize(patch, base = DEFAULTS) {
  const next = { ...clone(base), ...(patch && typeof patch === 'object' ? patch : {}) };
  const city = next.city && typeof next.city === 'object' ? next.city : {};
  next.city = {
    name: String(city.name || '').trim().slice(0, 40) || DEFAULT_CITY.name,
    lat: coordinate(city.lat, 89, DEFAULT_CITY.lat),
    lon: coordinate(city.lon, 179, DEFAULT_CITY.lon),
  };
  next.idleMinutes = clampNumber(next.idleMinutes, 1, 120, DEFAULTS.idleMinutes);
  next.idleMinutes = Math.round(next.idleMinutes);
  next.dimFactor = clampNumber(next.dimFactor, 0.4, 1, DEFAULTS.dimFactor);
  next.planEnd = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(next.planEnd || '')) ? String(next.planEnd) : DEFAULTS.planEnd;
  next.defaultTaskMinutes = clampNumber(next.defaultTaskMinutes, 15, 120, DEFAULTS.defaultTaskMinutes);
  next.defaultTaskMinutes = Math.round(next.defaultTaskMinutes);
  for (const key of ['primaryOnly', 'showWeather', 'showSchedule', 'showTasks', 'showHabits', 'showSeconds', 'reduceMotion', 'startAtLogin', 'screensaverInstalled', 'paused']) {
    next[key] = Boolean(next[key]);
  }
  return next;
}

class SettingsStore {
  constructor(options = {}) {
    this.file = options.file || '';
    this.state = sanitize({});
    this.lastError = '';
    this.load();
  }

  load() {
    if (!this.file) return this.state;
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      this.state = sanitize(parsed);
    } catch (error) {
      if (error && error.code !== 'ENOENT') {
        this.lastError = error.message || String(error);
        // Keep a damaged file for inspection instead of silently deleting it.
        try {
          fs.renameSync(this.file, `${this.file}.broken`);
        } catch {
          /* ignore */
        }
      }
      this.state = sanitize({});
    }
    return this.state;
  }

  save() {
    if (!this.file) return false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, `${JSON.stringify(this.state, null, 2)}\n`, 'utf8');
      return true;
    } catch (error) {
      this.lastError = error && error.message ? error.message : String(error);
      return false;
    }
  }

  get() {
    return clone(this.state);
  }

  update(patch) {
    this.state = sanitize(patch, this.state);
    this.save();
    return this.get();
  }
}

module.exports = {
  DEFAULT_CITY,
  CITY_PRESETS,
  DEFAULTS,
  sanitize,
  SettingsStore,
};
