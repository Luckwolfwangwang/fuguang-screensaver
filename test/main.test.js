'use strict';

/**
 * Smoke test for src/main.js against a fake `electron` module.
 *
 * The harness sandbox cannot start a real Electron process (its runtime uses
 * named pipes, which the sandbox denies), so this drives the real main-process
 * code: boot, tray, idle detection, multi-display overlay, state push and hide.
 */

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuguang-main-'));
const todoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuguang-todo-'));

process.env.FUGUANG_SCREENSAVER_DATA_DIR = dataDir;
process.env.FUGUANG_TODO_DATA_DIR = todoDir;
process.env.FUGUANG_SCREENSAVER_TEST = '1';
delete process.env.FUGUANG_SCREENSAVER_CAPTURE;
delete process.env.FUGUANG_SCREENSAVER_DEMO;

process.env.NODE_PATH = path.join(__dirname, 'mocks', 'node_modules');
Module._initPaths();

// NODE_PATH only helps when the project has no node_modules of its own. CI runs
// `npm ci` first, so `require('electron')` would resolve to the real package
// (which exports the binary path when loaded by plain Node) and main.js would
// crash on `app.setName`. Intercept the request instead.
const MOCK_ELECTRON = path.join(__dirname, 'mocks', 'node_modules', 'electron');
const originalLoad = Module._load;
Module._load = function loadElectronMock(request, parent, isMain) {
  if (request === 'electron') return originalLoad.call(this, MOCK_ELECTRON, parent, isMain);
  return originalLoad.call(this, request, parent, isMain);
};

const pad = (value) => String(value).padStart(2, '0');
const today = (() => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
})();

function hhmmLater(minutes) {
  const date = new Date(Date.now() + minutes * 60000);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

fs.writeFileSync(path.join(todoDir, 'data.json'), JSON.stringify({
  appointments: [
    { id: 'a1', title: '小组汇报', date: today, time: hhmmLater(120), quadrant: 1, location: '学校', done: false },
  ],
  tasks: [
    { id: 't1', title: '读论文', date: today, quadrant: 1, done: false },
  ],
  habits: [
    { id: 'h1', title: '背单词', time: '20:00', checkins: {} },
  ],
}, null, 2), 'utf8');

// Pre-create the settings file so boot() does not do its first-run preview.
fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({ idleMinutes: 5 }), 'utf8');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const electron = require('electron');
const main = require('../src/main');

test('main boots: tray, IPC and hotkey are wired', async () => {
  await main.bootPromise;
  const state = electron.__state;
  assert.equal(state.trays.length, 1, 'tray created');
  assert.match(state.trays[0].tooltip, /邦布屏保/);
  assert.ok(state.ipcHandlers.has('settings:get'));
  assert.ok(state.ipcHandlers.has('settings:save'));
  assert.ok(state.ipcHandlers.has('settings:install-scr'));
  assert.ok(state.ipcListeners.has('ss:ready'));
  assert.ok(state.ipcListeners.has('ss:exit'));
  assert.ok(state.shortcuts.some((item) => item.accelerator === 'Control+Alt+B'));
});

test('overlay stays away while the machine is in use', () => {
  electron.__state.idleSeconds = 3;
  main.tickIdle();
  assert.equal(electron.__state.windows.length, 0);
});

test('idle input raises a full-screen overlay on every display', async () => {
  const state = electron.__state;
  state.idleSeconds = 6 * 60;
  main.tickIdle();
  await delay(200);

  assert.equal(state.windows.length, 2, 'one window per display');
  assert.ok(state.windows.every((win) => win.visible && !win.isDestroyed()));
  assert.ok(state.windows.every((win) => win.options.skipTaskbar === true));
  assert.ok(state.windows.every((win) => win.options.alwaysOnTop === true));

  const roles = state.windows.map((win) => win.loaded.query.role).sort();
  assert.deepEqual(roles, ['primary', 'secondary']);

  const primary = state.windows.find((win) => win.loaded.query.role === 'primary');
  const messages = primary.webContents.sent.filter((item) => item.channel === 'ss:state');
  assert.ok(messages.length >= 1, 'state pushed to the renderer');
  const payload = messages[messages.length - 1].payload;
  assert.equal(payload.schedule.appointments.length, 1);
  assert.equal(payload.schedule.appointments[0].title, '小组汇报');
  assert.equal(payload.schedule.tasks.length, 1);
  assert.equal(payload.todoReadable, true);
  assert.equal(typeof payload.now, 'string');
  assert.ok(payload.schedule.plan, 'the auto timetable is attached');
  assert.equal(payload.schedule.plan.stats.totalTaskCount, 1);
  assert.ok(payload.schedule.plan.items.length >= 1, 'the day has at least one planned item');
  assert.ok(payload.schedule.plan.workdayEnd.match(/^\d{2}:\d{2}$/));
});

test('user activity hides the overlay again', async () => {
  const state = electron.__state;
  await delay(1900); // the first 1.8s after showing ignores activity
  state.idleSeconds = 0;
  main.tickIdle();
  assert.ok(state.windows.every((win) => win.visible === false), 'windows hidden');
});

test('an overlay raised by hand is not closed by the idle timer', async () => {
  const state = electron.__state;
  main.showOverlay({ force: true });
  await new Promise((resolve) => setTimeout(resolve, 300));
  await new Promise((resolve) => setTimeout(resolve, 1900));
  state.idleSeconds = 0;
  main.tickIdle();
  assert.ok(state.windows.every((win) => win.visible === true), 'manual overlay stays until real input');
  main.hideOverlay({ quit: false });
});

test('every overlay show re-arms the input guard', async () => {
  const state = electron.__state;
  const armCount = () => state.windows.reduce(
    (sum, win) => sum + win.webContents.sent.filter((msg) => msg.channel === 'ss:arm').length,
    0,
  );
  const before = armCount();
  main.showOverlay({ force: true });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const afterFirst = armCount();
  assert.ok(afterFirst > before, 'first show sends ss:arm');
  main.hideOverlay({ quit: false });
  main.showOverlay({ force: true });
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.ok(armCount() > afterFirst, 'second show sends ss:arm again');
  main.hideOverlay({ quit: false });
});

test('a second launch (desktop shortcut) raises the preview', async () => {
  const state = electron.__state;
  const handler = state.appHandlers && state.appHandlers['second-instance'];
  assert.ok(handler, 'second-instance handler registered');
  handler({}, ['FuguangScreensaver.exe']);
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.ok(state.windows.some((win) => win.visible === true), 'preview raised by the second launch');
  main.hideOverlay({ quit: false });
});

test('the settings IPC round-trips a change', async () => {
  const handler = electron.__state.ipcHandlers.get('settings:save');
  const result = await handler({}, { idleMinutes: 9 });
  assert.equal(result.settings.idleMinutes, 9);
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
  assert.equal(saved.idleMinutes, 9);
  const info = await electron.__state.ipcHandlers.get('settings:get')({});
  assert.equal(info.settings.idleMinutes, 9);
  assert.ok(Array.isArray(info.cityPresets) && info.cityPresets.length > 3);
});

test('quit clears timers, windows and the tray', async () => {
  main.quitApp();
  const state = electron.__state;
  assert.equal(state.quitCalled, true);
  assert.equal(state.windows.filter((win) => !win.isDestroyed()).length, 0);
  assert.equal(state.trays[0].isDestroyed(), true);
  await delay(30);
});

after(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
  fs.rmSync(todoDir, { recursive: true, force: true });
});
