'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { sanitize, SettingsStore, CITY_PRESETS, DEFAULT_CITY, DEFAULTS } = require('../src/settings');

function tempFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuguang-settings-'));
  return { dir, file: path.join(dir, 'settings.json') };
}

test('defaults match the plan: 中关村, 5 minutes, everything visible', () => {
  const settings = sanitize({});
  assert.equal(settings.city.name, DEFAULT_CITY.name);
  assert.ok(Math.abs(settings.city.lat - 39.9836) < 0.001);
  assert.ok(Math.abs(settings.city.lon - 116.3165) < 0.001);
  assert.equal(settings.idleMinutes, 5);
  assert.equal(settings.showWeather, true);
  assert.equal(settings.showSchedule, true);
  assert.equal(settings.showTasks, true);
  assert.equal(settings.showHabits, true);
  assert.equal(settings.primaryOnly, false);
  assert.equal(settings.paused, false);
  assert.ok(CITY_PRESETS.length >= 8);
});

test('sanitize clamps bad input instead of trusting it', () => {
  const settings = sanitize({
    idleMinutes: 999,
    dimFactor: -4,
    city: { name: '   ', lat: 'abc', lon: 999 },
    primaryOnly: 'yes',
  });
  assert.equal(settings.idleMinutes, 120);
  assert.equal(settings.dimFactor, 0.4);
  assert.equal(settings.city.name, DEFAULT_CITY.name);
  assert.equal(settings.city.lat, DEFAULT_CITY.lat);
  assert.equal(settings.city.lon, DEFAULT_CITY.lon);
  assert.equal(settings.primaryOnly, true);
});

test('idleMinutes rounds to whole minutes and keeps at least 1', () => {
  assert.equal(sanitize({ idleMinutes: 0 }).idleMinutes, 1);
  assert.equal(sanitize({ idleMinutes: 7.6 }).idleMinutes, 8);
});

test('SettingsStore persists, reloads and keeps unknown keys out', () => {
  const { dir, file } = tempFile();
  const store = new SettingsStore({ file });
  store.update({ idleMinutes: 12, city: { name: '上海·人民广场', lat: 31.2304, lon: 121.4737 } });
  assert.ok(fs.existsSync(file));

  const reloaded = new SettingsStore({ file });
  assert.equal(reloaded.get().idleMinutes, 12);
  assert.equal(reloaded.get().city.name, '上海·人民广场');
  assert.equal(reloaded.get().showWeather, true);

  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(Object.keys(raw).sort(), Object.keys(DEFAULTS).sort());
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a broken settings file falls back to defaults and is kept as .broken', () => {
  const { dir, file } = tempFile();
  fs.writeFileSync(file, '{ this is not json', 'utf8');
  const store = new SettingsStore({ file });
  assert.equal(store.get().idleMinutes, 5);
  assert.ok(store.lastError.length > 0);
  assert.ok(fs.existsSync(`${file}.broken`));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a missing file is a normal first run, not an error', () => {
  const { dir, file } = tempFile();
  const store = new SettingsStore({ file });
  assert.equal(store.lastError, '');
  assert.equal(store.get().idleMinutes, 5);
  fs.rmSync(dir, { recursive: true, force: true });
});
