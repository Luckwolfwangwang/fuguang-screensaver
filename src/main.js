'use strict';

/**
 * 邦布屏保 (Bangboo Screensaver) main process.
 *
 * Two faces:
 *  - background mode: a tray app that watches the system idle timer and covers
 *    every display with the glass clock + weather + today's schedule;
 *  - screensaver mode (`/s`, what Windows passes to a .scr): show the overlay
 *    right away, then quit as soon as the user comes back.
 *
 * Everything is local: the schedule is read from 浮光待办's data file and the
 * weather comes from Open-Meteo, with a disk cache so an offline machine still
 * shows the last reading.
 */

const {
  app, BrowserWindow, ipcMain, screen, Menu, Tray, nativeImage,
  powerMonitor, globalShortcut, shell,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const Schedule = require('./schedule');
const Weather = require('./weather');
const Plan = require('./plan');
const { SettingsStore, CITY_PRESETS } = require('./settings');

const ROOT = path.join(__dirname, '..');
const APP_TITLE = '邦布屏保';
const VERSION = (() => {
  try {
    return require('../package.json').version;
  } catch {
    return '1.0.0';
  }
})();
const ICON_PATH = path.join(ROOT, 'assets', 'icon.ico');
const PRELOAD_PATH = path.join(__dirname, 'preload.js');
const SCENE_HTML = path.join(__dirname, 'renderer', 'index.html');
const SETTINGS_HTML = path.join(__dirname, 'renderer', 'settings.html');
const SCR_STUB = path.join(ROOT, 'assets', 'FuguangScreensaver.scr');

const DEMO_MODE = process.env.FUGUANG_SCREENSAVER_DEMO === '1';
const TEST_MODE = process.env.FUGUANG_SCREENSAVER_TEST === '1';
const CAPTURE_MODE = process.env.FUGUANG_SCREENSAVER_CAPTURE === '1' || process.argv.includes('--capture');

const APP_DATA_DIR = process.env.FUGUANG_SCREENSAVER_DATA_DIR
  || path.join(app.getPath('appData'), 'FuguangScreensaver');
const TODO_DATA_DIR = process.env.FUGUANG_TODO_DATA_DIR
  || path.join(app.getPath('appData'), 'FuguangTodo');

const argv = process.argv.slice(1).map((value) => String(value));
const SCREENSAVER_MODE = argv.some((value) => /^\/s$/i.test(value) || value === '--screensaver');
const CONFIG_MODE = argv.some((value) => /^\/c/i.test(value) || value === '--config');
const PASSWORD_MODE = argv.some((value) => /^\/p$/i.test(value));
const START_HIDDEN = argv.includes('--tray');

try {
  fs.mkdirSync(APP_DATA_DIR, { recursive: true });
} catch {
  /* the harness sandbox may deny AppData in constrained runs */
}

app.setName('FuguangScreensaver');
app.setPath('userData', APP_DATA_DIR);
app.setAppUserModelId('com.fuguang.screensaver');
if (CAPTURE_MODE) app.disableHardwareAcceleration();

// ---------------------------------------------------------------------------
// Single instance
// ---------------------------------------------------------------------------
// Windows launches the .scr shim while the tray app may already be running.
// The shim starts this exe a second time; that instance hands the request over
// and leaves, so the overlay never gets painted twice.
const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const flags = (Array.isArray(commandLine) ? commandLine : []).slice(1).map(String);
    const isScreensaver = flags.some((value) => /^\/s$/i.test(value) || value === '--screensaver');
    const isConfig = flags.some((value) => /^\/c/i.test(value) || value === '--config');
    const isTray = flags.includes('--tray');
    if (isScreensaver) {
      showOverlay({ force: true });
    } else if (isConfig) {
      openSettings();
    } else if (!isTray) {
      // A desktop shortcut double click while the tray app is alive should still
      // feel like "open the saver", not "nothing happened".
      showOverlay({ force: true });
    }
  });
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const settingsFile = path.join(APP_DATA_DIR, 'settings.json');
const weatherCacheFile = path.join(APP_DATA_DIR, 'weather-cache.json');
const logFile = path.join(APP_DATA_DIR, 'app.log');

let settingsStore = null;
let settings = null;
let overlayWindows = new Map(); // display id -> BrowserWindow
let overlayVisible = false;
let overlayBusy = false;
// 'idle' = shown because the machine went idle (auto-hide on activity),
// 'manual' = user asked for it (tray / hotkey / double-click) - only input hides it
let overlayShownBy = 'manual';
let lastShowAt = 0;
let settingsWin = null;
let tray = null;
let quitting = false;
let idleTimer = null;
let dataTimer = null;
let lastSchedule = null;
let weatherState = { ok: false, error: '天气还没有获取' };
let weatherAt = 0;
let weatherBusy = false;
let captureDone = false;
let scrSynced = false;

const weatherService = new Weather.WeatherService({
  cacheFile: weatherCacheFile,
  ttl: 20 * 60 * 1000,
  timeout: 8000,
});

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------
function log(...parts) {
  const line = `[${new Date().toISOString()}] ${parts.map((part) => {
    if (typeof part === 'string') return part;
    try {
      return JSON.stringify(part);
    } catch {
      return String(part);
    }
  }).join(' ')}`;
  try {
    console.log(line);
  } catch {
    /* no console in a packaged build */
  }
  try {
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > 1.5 * 1024 * 1024) {
      fs.renameSync(logFile, `${logFile}.old`);
    }
    fs.appendFileSync(logFile, `${line}\r\n`, 'utf8');
  } catch {
    /* logging must never take the app down */
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function todoDataFile() {
  return path.join(TODO_DATA_DIR, 'data.json');
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
function setupSettings() {
  settingsStore = new SettingsStore({ file: settingsFile });
  settings = settingsStore.get();
  if (settingsStore.lastError) log('settings reset:', settingsStore.lastError);
}

function applySettings(patch, options = {}) {
  const previous = settings;
  settings = settingsStore.update(patch);
  if (previous.idleMinutes !== settings.idleMinutes || previous.paused !== settings.paused) {
    updateTray();
  }
  if (previous.idleMinutes !== settings.idleMinutes && settings.screensaverInstalled) {
    writeScreensaverTimeout().catch((error) => log('timeout update failed', error.message));
  }
  if (options.broadcast !== false) pushState();
  return settings;
}

function displaySettings() {
  return {
    showWeather: settings.showWeather,
    showSchedule: settings.showSchedule,
    showTasks: settings.showTasks,
    showHabits: settings.showHabits,
    showSeconds: settings.showSeconds,
    reduceMotion: settings.reduceMotion,
    dimFactor: settings.dimFactor,
    city: { name: settings.city.name, lat: settings.city.lat, lon: settings.city.lon },
    idleMinutes: settings.idleMinutes,
    primaryOnly: settings.primaryOnly,
    paused: settings.paused,
    planEnd: settings.planEnd,
    defaultTaskMinutes: settings.defaultTaskMinutes,
  };
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------
function withPlan(schedule, now = new Date()) {
  const plan = Plan.buildPlan(schedule, now, {
    workdayEnd: (settings && settings.planEnd) || '22:00',
    defaultTaskMinutes: (settings && settings.defaultTaskMinutes) || 30,
  });
  return { ...schedule, plan };
}

async function readSchedule(now = new Date()) {
  const file = todoDataFile();
  try {
    const raw = await fs.promises.readFile(file, 'utf8');
    const parsed = JSON.parse(raw);
    const schedule = Schedule.buildSchedule(parsed, now);
    return withPlan(schedule, now);
  } catch (error) {
    if (error && error.code !== 'ENOENT') log('todo data unreadable:', error.message);
    return withPlan(Schedule.buildSchedule(null, now), now);
  }
}

async function refreshWeather(options = {}) {
  if (DEMO_MODE) {
    weatherState = { ok: true, data: Weather.DEMO_WEATHER };
    weatherAt = Date.now();
    if (options.broadcast !== false) pushState();
    return weatherState;
  }
  if (weatherBusy) return weatherState;
  weatherBusy = true;
  try {
    const { city } = settings;
    const result = await weatherService.get({ lat: city.lat, lon: city.lon });
    if (result.ok) {
      weatherState = { ok: true, data: result.data, stale: Boolean(result.stale), error: result.error || '' };
      weatherAt = Date.now();
      log('weather ok', `${result.data.temp}°`, result.data.label, result.stale ? '(cached)' : '');
    } else {
      weatherState = { ok: false, error: result.error || '天气获取失败' };
      log('weather failed:', result.error);
    }
    return weatherState;
  } finally {
    weatherBusy = false;
    if (options.broadcast !== false) pushState();
  }
}

function currentState() {
  const schedule = lastSchedule || withPlan(Schedule.buildSchedule(null, new Date()));
  return {
    now: new Date().toISOString(),
    version: VERSION,
    schedule,
    weather: weatherState,
    settings: displaySettings(),
    demo: DEMO_MODE,
    todoReadable: Boolean(schedule.loaded),
  };
}

function pushState() {
  const payload = currentState();
  for (const win of overlayWindows.values()) {
    if (!win || win.isDestroyed()) continue;
    try {
      win.webContents.send('ss:state', payload);
    } catch {
      /* a reloading window can miss one frame */
    }
  }
  if (settingsWin && !settingsWin.isDestroyed()) {
    try {
      settingsWin.webContents.send('settings:state', payload);
    } catch {
      /* ignore */
    }
  }
}

// ---------------------------------------------------------------------------
// Overlay windows
// ---------------------------------------------------------------------------
function isPrimaryDisplay(display) {
  return display && display.id === screen.getPrimaryDisplay().id;
}

function overlayQuery(display) {
  return {
    role: isPrimaryDisplay(display) ? 'primary' : 'secondary',
    display: String(display.id),
  };
}

function ensureOverlayWindow(display) {
  const existing = overlayWindows.get(display.id);
  if (existing && !existing.isDestroyed()) return existing;

  const bounds = display.bounds;
  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    transparent: false,
    backgroundColor: '#05070f',
    show: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    title: APP_TITLE,
    icon: ICON_PATH,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  win.setMenu(null);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setSkipTaskbar(true);
  try {
    win.setFullScreenable(false);
  } catch {
    /* older builds */
  }

  win.loadFile(SCENE_HTML, { query: overlayQuery(display) });

  win.webContents.on('did-finish-load', () => {
    if (!win.isDestroyed()) win.webContents.send('ss:state', currentState());
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('closed', () => {
    overlayWindows.delete(display.id);
  });
  win.on('render-process-gone', () => {
    log('overlay renderer gone; closing');
    overlayWindows.delete(display.id);
    if (overlayWindows.size === 0) hideOverlay({ quit: false });
  });

  overlayWindows.set(display.id, win);
  return win;
}

function positionOverlayWindow(win, display) {
  if (!win || win.isDestroyed()) return;
  const bounds = display.bounds;
  try {
    win.setBounds(bounds);
  } catch {
    /* a display can disappear mid-call */
  }
}

function startDataTimer() {
  if (dataTimer) clearInterval(dataTimer);
  dataTimer = setInterval(async () => {
    if (!overlayVisible || quitting) return;
    lastSchedule = await readSchedule(new Date());
    if (Date.now() - weatherAt > 15 * 60 * 1000) {
      refreshWeather().catch((error) => log('weather refresh failed', error.message));
    }
    pushState();
  }, 30000);
}

function stopDataTimer() {
  if (dataTimer) clearInterval(dataTimer);
  dataTimer = null;
}

async function showOverlay(options = {}) {
  if (quitting || overlayVisible || overlayBusy) return;
  if (screensaverBlocked() && !options.force) return;
  overlayBusy = true;
  overlayShownBy = options.byIdle ? 'idle' : 'manual';
  try {
    const displays = settings.primaryOnly ? [screen.getPrimaryDisplay()] : screen.getAllDisplays();
    lastSchedule = await readSchedule(new Date());
    if (!weatherState.ok || Date.now() - weatherAt > 10 * 60 * 1000) {
      refreshWeather().catch((error) => log('weather refresh failed', error.message));
    }

    // drop windows for displays that are no longer covered
    const wanted = new Set(displays.map((display) => display.id));
    for (const [id, win] of overlayWindows) {
      if (wanted.has(id)) continue;
      try {
        win.destroy();
      } catch {
        /* ignore */
      }
      overlayWindows.delete(id);
    }

    overlayVisible = true;
    lastShowAt = Date.now();
    const windows = displays.map((display) => {
      const win = ensureOverlayWindow(display);
      positionOverlayWindow(win, display);
      return { win, display };
    });
    for (const { win } of windows) {
      if (win.isDestroyed()) continue;
      try {
        win.webContents.send('ss:arm');
      } catch {
        /* a reloading window can miss this; the renderer also arms on load */
      }
      win.show();
      try {
        win.moveTop();
      } catch {
        /* ignore */
      }
    }
    const primary = windows.find(({ display }) => isPrimaryDisplay(display));
    if (primary && !primary.win.isDestroyed()) {
      primary.win.focus();
    }
    pushState();
    startDataTimer();
    log('overlay shown on', windows.length, 'display(s)', options.force ? '(forced)' : '');
  } finally {
    overlayBusy = false;
  }
}

function hideOverlay(options = {}) {
  if (!overlayVisible) return;
  overlayVisible = false;
  stopDataTimer();
  for (const win of overlayWindows.values()) {
    if (!win || win.isDestroyed()) continue;
    try {
      win.hide();
    } catch {
      /* ignore */
    }
  }
  log('overlay hidden');
  // A .scr instance exists only to paint the saver, so it ends with it.
  if (SCREENSAVER_MODE && options.quit !== false) quitApp();
}

function screensaverBlocked() {
  return Boolean(settings && settings.paused);
}

// ---------------------------------------------------------------------------
// Idle watcher
// ---------------------------------------------------------------------------
function tickIdle() {
  if (quitting) return;
  let idleSeconds = 0;
  try {
    idleSeconds = powerMonitor.getSystemIdleTime();
  } catch {
    idleSeconds = 0;
  }
  if (overlayVisible) {
    if (Date.now() - lastShowAt < 1800) return;
    if (overlayShownBy === 'idle' && idleSeconds < 2) {
      hideOverlay();
      return;
    }
    return;
  }
  if (SCREENSAVER_MODE) {
    if (!overlayBusy && !overlayVisible) showOverlay({ force: true, byIdle: idleSeconds >= 5 });
    return;
  }
  if (settings.paused) return;
  if (settingsWin && !settingsWin.isDestroyed() && settingsWin.isVisible()) return;
  if (idleSeconds >= settings.idleMinutes * 60) showOverlay({ byIdle: true });
}

function startIdleWatcher() {
  if (idleTimer) return;
  idleTimer = setInterval(tickIdle, 1000);
}

function stopIdleWatcher() {
  if (idleTimer) clearInterval(idleTimer);
  idleTimer = null;
}

// ---------------------------------------------------------------------------
// Tray
// ---------------------------------------------------------------------------
function updateTray() {
  if (!tray) return;
  const parts = [`空闲 ${settings.idleMinutes} 分钟启动`];
  if (settings.paused) parts.push('已暂停');
  if (settings.city && settings.city.name) parts.push(settings.city.name);
  try {
    tray.setToolTip(`${APP_TITLE} · ${parts.join(' · ')}`);
  } catch {
    /* tray can vanish during shutdown */
  }
  rebuildTrayMenu();
}

function buildTrayMenu() {
  const idleLabel = `空闲 ${settings.idleMinutes} 分钟后启动`;
  return Menu.buildFromTemplate([
    { label: '立即预览屏保', accelerator: 'Control+Alt+B', click: () => showOverlay({ force: true }) },
    { label: idleLabel, enabled: false },
    { type: 'separator' },
    {
      label: '空闲自动启动',
      type: 'checkbox',
      checked: !settings.paused,
      click: (item) => applySettings({ paused: !item.checked }),
    },
    { label: '设置…', click: () => openSettings() },
    {
      label: settings.screensaverInstalled ? '取消 Windows 屏保' : '设为 Windows 屏保',
      click: () => {
        toggleScreensaver().catch((error) => log('screensaver toggle failed', error.message));
      },
    },
    { type: 'separator' },
    {
      label: '开机自启',
      type: 'checkbox',
      checked: Boolean(settings.startAtLogin),
      click: (item) => applyLoginItem(item.checked),
    },
    { type: 'separator' },
    { label: '退出', click: () => quitApp() },
  ]);
}

function rebuildTrayMenu() {
  if (!tray) return;
  try {
    tray.setContextMenu(buildTrayMenu());
  } catch (error) {
    log('tray menu update failed', error.message);
  }
}

function setupTray() {
  try {
    tray = new Tray(nativeImage.createFromPath(ICON_PATH));
    tray.setToolTip(APP_TITLE);
    tray.on('click', () => showOverlay({ force: true }));
    tray.on('double-click', () => openSettings());
    rebuildTrayMenu();
  } catch (error) {
    log('tray setup failed', error.message);
  }
}

// ---------------------------------------------------------------------------
// Settings window
// ---------------------------------------------------------------------------
function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (settingsWin.isMinimized()) settingsWin.restore();
    settingsWin.show();
    settingsWin.focus();
    settingsWin.webContents.send('settings:state', currentState());
    return;
  }
  settingsWin = new BrowserWindow({
    width: 900,
    height: 760,
    minWidth: 760,
    minHeight: 600,
    frame: false,
    backgroundColor: '#0a0f1c',
    show: false,
    resizable: true,
    title: `${APP_TITLE} · 设置`,
    icon: ICON_PATH,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });
  settingsWin.setMenu(null);
  settingsWin.loadFile(SETTINGS_HTML);
  settingsWin.once('ready-to-show', () => {
    if (!settingsWin || settingsWin.isDestroyed()) return;
    settingsWin.show();
    settingsWin.focus();
  });
  settingsWin.webContents.on('did-finish-load', () => {
    if (settingsWin && !settingsWin.isDestroyed()) {
      settingsWin.webContents.send('settings:state', currentState());
    }
  });
  settingsWin.on('closed', () => {
    settingsWin = null;
  });
  settingsWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

function closeSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.hide();
}

// ---------------------------------------------------------------------------
// Windows screensaver integration
// ---------------------------------------------------------------------------
function runReg(args) {
  return new Promise((resolve) => {
    execFile('reg.exe', args, { windowsHide: true }, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        stdout: String(stdout || ''),
        error: error ? String(stderr || error.message).trim() : '',
      });
    });
  });
}

function scrTargetPath() {
  const base = process.env.LOCALAPPDATA || app.getPath('appData');
  return path.join(base, 'FuguangScreensaver', 'FuguangScreensaver.scr');
}

async function writeScreensaverTimeout() {
  const seconds = Math.max(60, Math.round(settings.idleMinutes * 60));
  await runReg(['add', 'HKCU\\Control Panel\\Desktop', '/v', 'ScreenSaveTimeOut', '/t', 'REG_SZ', '/d', String(seconds), '/f']);
}

async function installScreensaver() {
  if (process.platform !== 'win32') return { ok: false, error: '只有 Windows 支持注册系统屏保' };
  if (!fs.existsSync(SCR_STUB)) {
    return { ok: false, error: '安装包里缺少 .scr 启动组件（assets/FuguangScreensaver.scr），请重新下载便携版' };
  }
  const target = scrTargetPath();
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(SCR_STUB, target);
    fs.writeFileSync(`${target}.path`, process.execPath, 'utf8');
  } catch (error) {
    return { ok: false, error: `写入屏保文件失败：${error.message}` };
  }
  const add = await runReg(['add', 'HKCU\\Control Panel\\Desktop', '/v', 'SCRNSAVE.EXE', '/t', 'REG_SZ', '/d', target, '/f']);
  if (!add.ok) return { ok: false, error: `写入注册表失败：${add.error}` };
  await runReg(['add', 'HKCU\\Control Panel\\Desktop', '/v', 'ScreenSaveActive', '/t', 'REG_SZ', '/d', '1', '/f']);
  await writeScreensaverTimeout();
  applySettings({ screensaverInstalled: true }, { broadcast: false });
  updateTray();
  pushState();
  log('screensaver installed ->', target);
  return { ok: true, path: target };
}

async function uninstallScreensaver() {
  const target = scrTargetPath();
  await runReg(['add', 'HKCU\\Control Panel\\Desktop', '/v', 'ScreenSaveActive', '/t', 'REG_SZ', '/d', '0', '/f']);
  await runReg(['delete', 'HKCU\\Control Panel\\Desktop', '/v', 'SCRNSAVE.EXE', '/f']);
  try {
    if (fs.existsSync(target)) fs.unlinkSync(target);
    if (fs.existsSync(`${target}.path`)) fs.unlinkSync(`${target}.path`);
  } catch {
    /* the folder may be in use */
  }
  applySettings({ screensaverInstalled: false }, { broadcast: false });
  updateTray();
  pushState();
  log('screensaver uninstalled');
  return { ok: true };
}

async function toggleScreensaver() {
  if (settings.screensaverInstalled) return uninstallScreensaver();
  return installScreensaver();
}

/** Point the flag at reality, in case the user changed it from Windows' own dialog. */
async function verifyScreensaverState() {
  if (TEST_MODE || DEMO_MODE) return;
  if (process.platform !== 'win32') return;
  const result = await runReg(['query', 'HKCU\\Control Panel\\Desktop', '/v', 'SCRNSAVE.EXE']);
  const installed = result.ok && result.stdout.toLowerCase().includes('fuguangscreensaver.scr');
  if (installed !== Boolean(settings.screensaverInstalled)) {
    settings = settingsStore.update({ screensaverInstalled: installed });
    if (tray) updateTray();
  }
  scrSynced = true;
}

function applyLoginItem(enabled) {
  settings = settingsStore.update({ startAtLogin: Boolean(enabled) });
  updateTray();
  if (process.platform !== 'win32') return;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      path: process.execPath,
      args: ['--tray'],
    });
  } catch (error) {
    log('login item failed', error.message);
  }
}

// ---------------------------------------------------------------------------
// Quit
// ---------------------------------------------------------------------------
function quitApp() {
  if (quitting) return;
  quitting = true;
  stopIdleWatcher();
  stopDataTimer();
  try {
    globalShortcut.unregisterAll();
  } catch {
    /* ignore */
  }
  for (const win of overlayWindows.values()) {
    if (win && !win.isDestroyed()) win.destroy();
  }
  overlayWindows.clear();
  if (tray && !tray.isDestroyed()) {
    try {
      tray.destroy();
    } catch {
      /* ignore */
    }
  }
  tray = null;
  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.destroy();
  app.quit();
}

// ---------------------------------------------------------------------------
// Capture mode (docs/preview-*.png)
// ---------------------------------------------------------------------------
async function runCapture() {
  if (captureDone || !overlayVisible) return;
  captureDone = true;
  const docs = path.join(ROOT, 'docs');
  fs.mkdirSync(docs, { recursive: true });
  const primaryDisplay = screen.getPrimaryDisplay();
  const primary = overlayWindows.get(primaryDisplay.id)
    || [...overlayWindows.values()].find((win) => win && !win.isDestroyed());
  if (!primary) {
    log('capture: no window');
    return quitApp();
  }
  const shoot = async (name) => {
    const image = await primary.webContents.capturePage();
    fs.writeFileSync(path.join(docs, `preview-${name}.png`), image.toPNG());
    log('captured', name);
  };

  await delay(1600);
  await shoot('screensaver');

  // a sleepy mascot, for the README
  await primary.webContents.executeJavaScript("document.body.dataset.mood = 'sleepy'; document.getElementById('hint')?.classList.add('hidden');").catch(() => {});
  await delay(700);
  await shoot('sleepy');

  // the empty state: no todo file yet
  const emptySchedule = withPlan(Schedule.buildSchedule(null, new Date()), new Date());
  lastSchedule = emptySchedule;
  primary.webContents.send('ss:state', {
    ...currentState(),
    schedule: emptySchedule,
    todoReadable: false,
  });
  await delay(700);
  await shoot('empty');

  // settings window
  openSettings();
  await delay(1800);
  if (settingsWin && !settingsWin.isDestroyed()) {
    const image = await settingsWin.webContents.capturePage();
    fs.writeFileSync(path.join(docs, 'preview-settings.png'), image.toPNG());
    log('captured settings');
  }
  await delay(300);
  log('capture complete');
  quitApp();
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
function setupIpc() {
  ipcMain.on('ss:ready', (event) => {
    try {
      event.sender.send('ss:state', currentState());
    } catch {
      /* ignore */
    }
  });

  ipcMain.on('ss:exit', () => {
    hideOverlay();
  });

  ipcMain.on('ss:open-settings', () => {
    hideOverlay({ quit: false });
    openSettings();
  });

  ipcMain.handle('settings:get', () => ({
    settings,
    version: VERSION,
    cityPresets: CITY_PRESETS,
    screensaverInstalled: Boolean(settings.screensaverInstalled),
    screensaverPath: scrTargetPath(),
    scrStubPresent: fs.existsSync(SCR_STUB),
    dataDir: APP_DATA_DIR,
    todoDir: TODO_DATA_DIR,
    todoFile: todoDataFile(),
    todoFilePresent: fs.existsSync(todoDataFile()),
    weather: weatherState,
    platform: process.platform,
  }));

  ipcMain.handle('settings:save', (_event, patch) => {
    const next = applySettings(patch || {});
    if (Object.prototype.hasOwnProperty.call(patch || {}, 'startAtLogin')) {
      applyLoginItem(Boolean(patch.startAtLogin));
    }
    return { settings: next };
  });

  ipcMain.on('settings:preview', () => {
    showOverlay({ force: true });
  });

  ipcMain.handle('settings:install-scr', () => installScreensaver());
  ipcMain.handle('settings:uninstall-scr', () => uninstallScreensaver());

  ipcMain.on('settings:close', () => closeSettings());
  ipcMain.on('settings:open-data-folder', () => {
    shell.openPath(APP_DATA_DIR).catch(() => {});
  });
  ipcMain.on('settings:open-todo-folder', () => {
    shell.openPath(TODO_DATA_DIR).catch(() => {});
  });

  ipcMain.handle('settings:test-weather', async () => {
    await refreshWeather();
    return { weather: weatherState };
  });

  ipcMain.handle('settings:reset-weather-cache', async () => {
    try {
      fs.rmSync(weatherCacheFile, { force: true });
    } catch {
      /* ignore */
    }
    weatherService.memory = null;
    weatherState = { ok: false, error: '天气还没有获取' };
    await refreshWeather();
    return { weather: weatherState };
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function boot() {
  setupSettings();
  setupIpc();
  // A /s instance lives only as long as the saver is on screen: no tray icon.
  if (!SCREENSAVER_MODE) setupTray();
  startIdleWatcher();

  if (!START_HIDDEN && !SCREENSAVER_MODE && !CAPTURE_MODE && !CONFIG_MODE && !TEST_MODE) {
    // A plain double click should always feel like "the saver works": show it
    // once, then fall back to the tray. Autostart passes --tray to skip this.
    await delay(900);
    showOverlay({ force: true });
  }

  if (CONFIG_MODE) {
    openSettings();
  }

  if (SCREENSAVER_MODE) {
    await delay(120);
    let idleAtLaunch = 0;
    try {
      idleAtLaunch = powerMonitor.getSystemIdleTime();
    } catch {
      idleAtLaunch = 0;
    }
    showOverlay({ force: true, byIdle: idleAtLaunch >= 5 });
  }

  if (!SCREENSAVER_MODE) {
    globalShortcut.register('Control+Alt+B', () => showOverlay({ force: true }));
  }

  verifyScreensaverState().catch((error) => log('screensaver verify failed', error.message));

  if (CAPTURE_MODE) {
    await delay(200);
    await showOverlay({ force: true });
    if (overlayWindows.size > 0) {
      setTimeout(() => {
        runCapture().catch((error) => {
          log('capture failed', error.message);
          process.exitCode = 1;
          quitApp();
        });
      }, 400);
    }
  }

  log(`${APP_TITLE} ${VERSION} ready · ${SCREENSAVER_MODE ? 'screensaver mode' : 'tray mode'} · idle ${settings.idleMinutes}min`);
}

const bootPromise = app.whenReady().then(() => boot()).catch((error) => {
  log('boot failed:', error && error.stack ? error.stack : error);
  quitApp();
});

// Test hooks: the mock-Electron smoke test (test/main.test.js) drives these.
module.exports = {
  bootPromise,
  tickIdle,
  showOverlay,
  hideOverlay,
  quitApp,
  currentState,
  getSettings: () => settings,
};

app.on('will-quit', () => {
  try {
    globalShortcut.unregisterAll();
  } catch {
    /* ignore */
  }
});

app.on('window-all-closed', () => {
  if (SCREENSAVER_MODE || CONFIG_MODE) quitApp();
});

process.on('uncaughtException', (error) => {
  log('uncaught:', error && error.stack ? error.stack : String(error));
});
