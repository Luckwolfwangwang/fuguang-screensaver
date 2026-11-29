'use strict';

/**
 * Settings window logic. Every control auto-saves through the preload bridge;
 * the little toast only confirms that the change is on disk.
 */

const $ = (id) => document.getElementById(id);

let info = {
  settings: {},
  cityPresets: [],
  version: '1.2.4',
  screensaverInstalled: false,
  weather: null,
};

let toastTimer = null;

function toast(message) {
  const node = $('toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 1800);
}

async function save(patch, message = '已保存') {
  try {
    const result = await window.fuguang.saveSettings(patch);
    if (result && result.settings) info.settings = result.settings;
    toast(message);
  } catch (error) {
    toast(`保存失败：${error && error.message ? error.message : error}`);
  }
}

function formatTemp(weather) {
  if (!weather) return '还没有获取过天气';
  if (!weather.ok) return weather.error || '天气获取失败';
  const data = weather.data || {};
  return `${data.temp}° ${data.label} · 更新于 ${new Date(data.updatedAt || Date.now()).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`;
}

function matchPreset(city) {
  return (info.cityPresets || []).find((preset) => (
    Math.abs(preset.lat - Number(city.lat)) < 0.02 && Math.abs(preset.lon - Number(city.lon)) < 0.02
  ));
}

function renderCities() {
  const select = $('citySelect');
  const city = info.settings.city || { name: '北京·中关村', lat: 39.9836, lon: 116.3165 };
  const presets = info.cityPresets || [];
  const matched = matchPreset(city);
  select.innerHTML = `${presets.map((preset) => `<option value="${preset.name}">${preset.name}</option>`).join('')}<option value="__custom">自定义坐标…</option>`;
  select.value = matched ? matched.name : '__custom';
  const custom = $('customCity');
  custom.hidden = Boolean(matched);
  $('cityLat').value = Number(city.lat).toFixed(3);
  $('cityLon').value = Number(city.lon).toFixed(3);
  $('cityNote').textContent = `天气来自 Open-Meteo · 当前 ${city.name}`;
}

function renderScreensaver() {
  const installed = Boolean(info.screensaverInstalled);
  const button = $('scrBtn');
  button.textContent = installed ? '取消系统屏保' : '设为系统屏保';
  button.classList.toggle('danger', installed);
  $('scrNote').textContent = installed
    ? '已注册到 Windows 的屏保设置'
    : '把邦布屏保挂到 Windows 的屏保设置里';
  $('scrHint').textContent = installed
    ? 'Windows 待机到时间会自动播放；在「设置 → 个性化 → 锁屏界面 → 屏幕保护程序」里也能看到它。'
    : 'Windows 会在屏保设置里显示它；待机到时间自动播放，动一下鼠标就退出。';
}

function renderWeatherNote() {
  const note = $('weatherNote');
  if (!note) return;
  note.textContent = formatTemp(info.weather);
}

function populate() {
  const settings = info.settings || {};
  $('version').textContent = `v${info.version}`;
  $('aboutVersion').textContent = info.version;

  const idle = Math.min(30, Math.max(1, Number(settings.idleMinutes) || 5));
  $('idleRange').value = String(idle);
  $('idleValue').textContent = `${idle} 分钟`;

  $('primaryOnly').checked = Boolean(settings.primaryOnly);
  $('autoStart').checked = !settings.paused;
  $('showWeather').checked = settings.showWeather !== false;
  $('showSchedule').checked = settings.showSchedule !== false;
  $('showTasks').checked = settings.showTasks !== false;
  $('showHabits').checked = settings.showHabits !== false;
  $('showSeconds').checked = settings.showSeconds !== false;
  $('reduceMotion').checked = Boolean(settings.reduceMotion);
  $('startAtLogin').checked = Boolean(settings.startAtLogin);

  if (info.todoFile) $('todoPath').textContent = info.todoFile;
  if (info.dataDir) $('dataPath').textContent = info.dataDir;

  renderCities();
  renderScreensaver();
  renderWeatherNote();

  $('planEnd').value = settings.planEnd || '22:00';
  $('defaultTaskMinutes').value = String(settings.defaultTaskMinutes || 30);
}

function bind() {
  $('closeBtn').addEventListener('click', () => window.fuguang.closeSettings());
  $('previewBtn').addEventListener('click', () => window.fuguang.preview());

  $('idleRange').addEventListener('input', () => {
    $('idleValue').textContent = `${$('idleRange').value} 分钟`;
  });
  $('idleRange').addEventListener('change', () => {
    const minutes = Number($('idleRange').value);
    save({ idleMinutes: minutes }, `${minutes} 分钟后自动启动`);
  });

  const toggles = [
    ['primaryOnly', 'primaryOnly', '只在主屏显示'],
    ['autoStart', 'paused', '空闲自动启动', true],
    ['showWeather', 'showWeather', '天气'],
    ['showSchedule', 'showSchedule', '今日日程'],
    ['showTasks', 'showTasks', '今日待办'],
    ['showHabits', 'showHabits', '习惯打卡'],
    ['showSeconds', 'showSeconds', '显示秒'],
    ['reduceMotion', 'reduceMotion', '减少动画'],
  ];

  for (const [elementId, key, label, invert] of toggles) {
    const element = $(elementId);
    element.addEventListener('change', () => {
      const checked = element.checked;
      save({ [key]: invert ? !checked : checked }, `${label}${checked ? '已开启' : '已关闭'}`);
    });
  }

  $('startAtLogin').addEventListener('change', () => {
    const enabled = $('startAtLogin').checked;
    save({ startAtLogin: enabled }, enabled ? '登录后自动驻留托盘' : '已取消开机自启');
  });

  $('citySelect').addEventListener('change', async () => {    const value = $('citySelect').value;
    if (value === '__custom') {
      $('customCity').hidden = false;
      return;
    }
    const preset = (info.cityPresets || []).find((item) => item.name === value);
    if (!preset) return;
    $('customCity').hidden = true;
    await save({ city: { name: preset.name, lat: preset.lat, lon: preset.lon } }, `城市已改为 ${preset.name}`);
    testWeather();
  });

  const applyCustom = async () => {
    const lat = Number($('cityLat').value);
    const lon = Number($('cityLon').value);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 89 || Math.abs(lon) > 179) {
      toast('请填写有效的经纬度');
      return;
    }
    await save({ city: { name: '自定义位置', lat, lon } }, '已更新坐标');
    testWeather();
  };
  $('cityLat').addEventListener('change', applyCustom);
  $('cityLon').addEventListener('change', applyCustom);

  $('planEnd').addEventListener('change', () => {
    const value = $('planEnd').value || '22:00';
    save({ planEnd: value }, `时间表排到 ${value}`);
  });

  $('defaultTaskMinutes').addEventListener('change', () => {
    const minutes = Math.max(15, Math.min(120, Number($('defaultTaskMinutes').value) || 30));
    $('defaultTaskMinutes').value = String(minutes);
    save({ defaultTaskMinutes: minutes }, `没写用时的任务按 ${minutes} 分钟排`);
  });

  $('weatherTestBtn').addEventListener('click', testWeather);

  $('scrBtn').addEventListener('click', async () => {
    const button = $('scrBtn');
    button.disabled = true;
    const label = button.textContent;
    button.textContent = '处理中…';
    try {
      const result = info.screensaverInstalled
        ? await window.fuguang.uninstallScreensaver()
        : await window.fuguang.installScreensaver();
      if (result && result.ok) {
        info.screensaverInstalled = !info.screensaverInstalled;
        renderScreensaver();
        toast(info.screensaverInstalled ? '已注册为 Windows 屏保' : '已取消系统屏保');
      } else {
        toast(result && result.error ? result.error : '操作失败');
        button.textContent = label;
      }
    } catch (error) {
      toast(`操作失败：${error && error.message ? error.message : error}`);
    } finally {
      button.disabled = false;
    }
  });

  $('openDataBtn').addEventListener('click', () => window.fuguang.openDataFolder());
  $('openTodoBtn').addEventListener('click', () => window.fuguang.openTodoFolder());

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') window.fuguang.closeSettings();
  });
}

async function testWeather() {
  const button = $('weatherTestBtn');
  button.disabled = true;
  button.textContent = '获取中…';
  $('weatherNote').textContent = '正在请求 Open-Meteo…';
  try {
    const result = await window.fuguang.testWeather();
    if (result && result.weather) info.weather = result.weather;
    renderWeatherNote();
  } catch (error) {
    $('weatherNote').textContent = `获取失败：${error && error.message ? error.message : error}`;
  } finally {
    button.disabled = false;
    button.textContent = '立即获取';
  }
}

async function boot() {
  if (!window.fuguang) {
    // opened directly in a browser (docs/preview capture): use a fake bridge
    window.fuguang = demoBridge();
  }
  try {
    info = await window.fuguang.getInfo();
  } catch (error) {
    toast(`读取设置失败：${error && error.message ? error.message : error}`);
    return;
  }
  populate();
  bind();
  window.fuguang.onStateUpdate((state) => {
    if (state && state.weather) {
      info.weather = state.weather;
      renderWeatherNote();
    }
  });
}

function demoBridge() {
  const settings = {
    city: { name: '北京·中关村', lat: 39.9836, lon: 116.3165 },
    idleMinutes: 5,
    primaryOnly: false,
    showWeather: true,
    showSchedule: true,
    showTasks: true,
    showHabits: true,
    showSeconds: true,
    reduceMotion: false,
    dimFactor: 0.86,
    startAtLogin: false,
    screensaverInstalled: false,
    paused: false,
    planEnd: '22:00',
    defaultTaskMinutes: 30,
  };
  const presets = [
    { name: '北京·中关村', lat: 39.9836, lon: 116.3165 },
    { name: '北京·天安门', lat: 39.9087, lon: 116.3975 },
    { name: '上海·人民广场', lat: 31.2304, lon: 121.4737 },
    { name: '广州·天河', lat: 23.1291, lon: 113.2644 },
    { name: '深圳·福田', lat: 22.5411, lon: 114.054 },
    { name: '杭州·西湖', lat: 30.2464, lon: 120.1546 },
    { name: '南京·新街口', lat: 32.0415, lon: 118.7785 },
  ];
  const weather = {
    ok: true,
    data: { temp: 6, feels: 3, label: '大部晴', icon: 'mostly-clear', updatedAt: new Date().toISOString() },
  };
  return {
    async getInfo() {
      return {
        settings,
        cityPresets: presets,
        version: '1.2.4',
        screensaverInstalled: false,
        screensaverPath: 'C:\\Users\\zbs\\AppData\\Local\\FuguangScreensaver\\FuguangScreensaver.scr',
        scrStubPresent: true,
        dataDir: 'C:\\Users\\zbs\\AppData\\Roaming\\FuguangScreensaver',
        todoDir: 'C:\\Users\\zbs\\AppData\\Roaming\\FuguangTodo',
        todoFile: 'C:\\Users\\zbs\\AppData\\Roaming\\FuguangTodo\\data.json',
        todoFilePresent: true,
        weather,
        platform: 'win32',
      };
    },
    async saveSettings(patch) {
      Object.assign(settings, patch);
      if (patch.city) settings.city = { ...settings.city, ...patch.city };
      return { settings };
    },
    preview() {},
    async installScreensaver() {
      return { ok: true };
    },
    async uninstallScreensaver() {
      return { ok: true };
    },
    async testWeather() {
      return { weather };
    },
    async resetWeatherCache() {
      return { weather };
    },
    closeSettings() {},
    openDataFolder() {},
    openTodoFolder() {},
    onStateUpdate() {},
  };
}

boot();
