'use strict';

/**
 * The screensaver scene. Everything here is local: the main process pushes a
 * state object (clock offset, settings, schedule, weather) through the preload
 * bridge; this file only paints it and watches for the "user is back" input.
 */

const QUADRANT_COLORS = { 1: '#ff7e7e', 2: '#63d7ff', 3: '#ffc46b', 4: '#b8a7ff' };

const state = {
  role: 'primary',
  settings: null,
  schedule: null,
  weather: null,
  offset: 0,
  mood: 'awake',
};

const $ = (id) => document.getElementById(id);

function pad(value) {
  return String(value).padStart(2, '0');
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function now() {
  return new Date(Date.now() + state.offset);
}

// ---------------------------------------------------------------------------
// Weather icons
// ---------------------------------------------------------------------------
const CLOUD = 'M6.4 17.6h10.9a3.5 3.5 0 0 0 .2-7 4.9 4.9 0 0 0-9.3-1.1 3.9 3.9 0 0 0-1.8 8.1z';
const CLOUD_SMALL = 'M8.4 17.4h9.2a2.9 2.9 0 0 0 .1-5.8 4 4 0 0 0-7.6-.9 3.2 3.2 0 0 0-1.7 6.7z';

function sun(scale = 1, cx = 12, cy = 12) {
  const rays = [
    [0, -5.6, 0, -4],
    [0, 5.6, 0, 4],
    [-5.6, 0, -4, 0],
    [5.6, 0, 4, 0],
    [-3.9, -3.9, -2.8, -2.8],
    [3.9, 3.9, 2.8, 2.8],
    [-3.9, 3.9, -2.8, 2.8],
    [3.9, -3.9, 2.8, -2.8],
  ];
  const lines = rays.map(([x1, y1, x2, y2]) => `<path d="M${cx + x1 * scale} ${cy + y1 * scale}L${cx + x2 * scale} ${cy + y2 * scale}"/>`).join('');
  return `<circle cx="${cx}" cy="${cy}" r="${3.6 * scale}"/>${lines}`;
}

function iconMarkup(icon, night) {
  switch (icon) {
    case 'clear':
      return night
        ? '<path d="M15.4 3.4a7.7 7.7 0 1 0 5.2 12.9 8.7 8.7 0 0 1-5.2-12.9z"/>'
        : sun(1);
    case 'mostly-clear':
      return night
        ? '<path d="M14.6 3.6a7.2 7.2 0 1 0 4.8 12.1 8.2 8.2 0 0 1-4.8-12.1z"/><path d="M17.4 4.2l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z"/>'
        : `${sun(0.78, 9.4, 9.4)}<path d="${CLOUD_SMALL}" opacity="0.9"/>`;
    case 'partly-cloudy':
      return `${sun(0.72, 8.6, 8.4)}<path d="${CLOUD_SMALL}"/>`;
    case 'cloudy':
      return `<path d="${CLOUD}" opacity="0.55" transform="translate(-2.2 -2.4) scale(0.86) translate(3.4 4.6)"/><path d="${CLOUD_SMALL}"/>`;
    case 'fog':
      return `<path d="${CLOUD}" opacity="0.85"/><path d="M6 19.4h5.4M13.2 19.4h4.8M8.4 21.4h7.4" opacity="0.7"/>`;
    case 'drizzle':
      return `<path d="${CLOUD}" opacity="0.9"/><path d="M8.6 19.2v1.4M12 19.2v1.4M15.4 19.2v1.4" opacity="0.85"/>`;
    case 'rain':
      return `<path d="${CLOUD}" opacity="0.9"/><path d="M8.2 19l-1 2.6M12 19l-1 2.6M15.8 19l-1 2.6" opacity="0.9"/>`;
    case 'snow':
      return `<path d="${CLOUD}" opacity="0.9"/><path d="M8.4 19.4v2.4M7.3 20.6h2.2M12 19.4v2.4M10.9 20.6h2.2M15.6 19.4v2.4M14.5 20.6h2.2" opacity="0.85"/>`;
    case 'thunder':
      return `<path d="${CLOUD}" opacity="0.9"/><path d="M13.2 18l-2.4 3h2l-1.2 3 3.2-3.6h-2z"/>`;
    default:
      return `<path d="${CLOUD}"/>`;
  }
}

function iconSvg(icon, night) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${iconMarkup(icon, night)}</svg>`;
}

// ---------------------------------------------------------------------------
// Stars
// ---------------------------------------------------------------------------
function setupStars() {
  const canvas = $('stars');
  if (!canvas) return;
  const context = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let stars = [];
  let frame = 0;
  let start = 0;

  const resize = () => {
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    const count = Math.round((canvas.width * canvas.height) / (dpr * dpr * 26000));
    stars = Array.from({ length: Math.max(60, Math.min(220, count)) }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height * 0.92,
      r: (0.4 + Math.random() * 1.5) * dpr,
      base: 0.18 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.35 + Math.random() * 0.8,
      tint: Math.random() < 0.22 ? 'teal' : 'cool',
    }));
    draw(0);
  };

  const draw = (elapsed) => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const star of stars) {
      const twinkle = 0.65 + 0.35 * Math.sin(elapsed * 0.001 * star.speed + star.phase);
      const alpha = Math.min(0.9, star.base * twinkle);
      const color = star.tint === 'teal' ? 'rgba(150, 255, 232,' : 'rgba(206, 229, 255,';
      context.beginPath();
      context.fillStyle = `${color}${alpha.toFixed(3)})`;
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
      if (star.r > 1.2 * dpr) {
        context.beginPath();
        context.fillStyle = `${color}${(alpha * 0.16).toFixed(3)})`;
        context.arc(star.x, star.y, star.r * 3.4, 0, Math.PI * 2);
        context.fill();
      }
    }
  };

  const reduce = () => document.body.dataset.reduceMotion === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const loop = (time) => {
    if (reduce()) {
      draw(0);
      frame = 0;
      return;
    }
    draw(time - start);
    frame = requestAnimationFrame(loop);
  };

  window.addEventListener('resize', resize);
  resize();
  if (!reduce()) {
    start = performance.now();
    frame = requestAnimationFrame(loop);
  }

  // keep the canvas cheap when the window is hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) {
      start = performance.now();
      frame = requestAnimationFrame(loop);
    }
  });
}

// ---------------------------------------------------------------------------
// Clock
// ---------------------------------------------------------------------------
const PERIODS = [
  [5, '凌晨'],
  [8, '早上'],
  [11, '上午'],
  [13, '中午'],
  [17, '下午'],
  [19, '傍晚'],
  [23, '晚上'],
  [24, '深夜'],
];

function periodText(hour) {
  for (const [limit, label] of PERIODS) {
    if (hour < limit) return label;
  }
  return '深夜';
}

function renderClock() {
  const date = now();
  const settings = state.settings || {};
  $('clockMain').textContent = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const seconds = $('clockSeconds');
  seconds.textContent = settings.showSeconds === false ? '' : `:${pad(date.getSeconds())}`;
  $('dateText').textContent = `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  $('weekdayText').textContent = weekdays[date.getDay()];
  $('periodText').textContent = periodText(date.getHours());
  document.body.dataset.theme = date.getHours() >= 19 || date.getHours() < 6 ? 'night' : 'day';
}

// ---------------------------------------------------------------------------
// Weather
// ---------------------------------------------------------------------------
function renderWeather() {
  const block = $('weatherBlock');
  const settings = state.settings || {};
  if (!settings.showWeather) {
    block.style.display = 'none';
    return;
  }
  block.style.display = '';

  const icon = $('weatherIcon');
  const temp = $('weatherTemp');
  const label = $('weatherLabel');
  const range = $('weatherRange');
  const hours = $('weatherHours');
  const meta = $('weatherMeta');
  const weather = state.weather;

  if (!weather || !weather.ok) {
    icon.innerHTML = iconSvg('cloudy', false);
    temp.textContent = '--°';
    label.textContent = weather && weather.error ? '天气获取失败' : '正在获取天气';
    range.textContent = '';
    hours.innerHTML = '';
    meta.textContent = '20 秒后自动重试';
    return;
  }

  const data = weather.data;
  icon.innerHTML = iconSvg(data.icon, data.night);
  temp.textContent = `${data.temp}°`;
  label.textContent = data.label;
  range.textContent = `高 ${data.high}° 低 ${data.low}°`;
  hours.innerHTML = (data.hourly || []).map((hour) => `
    <div class="weather-hour">
      <span class="hour-time">${escapeHtml(hour.time)}</span>
      ${iconSvg(hour.icon, false)}
      <span class="hour-temp">${hour.temp}°</span>
    </div>`).join('');

  const bits = [];
  const cityName = state.settings && state.settings.city ? state.settings.city.name : '';
  if (cityName) bits.push(cityName);
  bits.push(`体感 ${data.feels}°`);
  if (data.sunrise && data.sunset) bits.push(`日出 ${data.sunrise} 日落 ${data.sunset}`);
  if (weather.stale) bits.push('离线缓存');
  meta.textContent = bits.join('  ·  ');
}

// ---------------------------------------------------------------------------
// Schedule
// ---------------------------------------------------------------------------
const STATUS_BADGE = {
  now: '现在',
  next: '下一项',
  done: '已完成',
  past: '已过',
};

function renderSchedule() {
  const settings = state.settings || {};
  const schedule = state.schedule;
  if (!schedule) return;

  const panel = $('schedulePanel');
  panel.style.display = settings.showSchedule ? '' : 'none';

  const timeline = $('timeline');
  const empty = $('scheduleEmpty');
  const appointments = schedule.appointments || [];
  const count = appointments.length;
  $('scheduleCount').textContent = `${count} 件事`;

  if (!count) {
    timeline.innerHTML = '';
    empty.style.display = '';
    $('scheduleEmptyNote').textContent = schedule.loaded
      ? '浮光待办里没有今天的日程'
      : '没有读到浮光待办的数据 · 装好后自动显示';
  } else {
    empty.style.display = 'none';
    timeline.innerHTML = appointments.map((item) => {
      const color = QUADRANT_COLORS[item.quadrant] || QUADRANT_COLORS[2];
      const badge = STATUS_BADGE[item.status] || '';
      return `<li class="slot" data-status="${item.status}">
        <span class="slot-time">${item.time ? escapeHtml(item.time) : '未定'}</span>
        <span class="slot-dot" style="color:${color};background:${color}"></span>
        <span class="slot-body">
          <span class="slot-title">${escapeHtml(item.title)}</span>
          ${item.location ? `<span class="slot-loc">${escapeHtml(item.location)}</span>` : ''}
        </span>
        ${badge ? `<span class="slot-badge">${badge}</span>` : '<span></span>'}
      </li>`;
    }).join('');
  }

  // tasks + habits panel
  const todoPanel = $('todoPanel');
  const showTasks = settings.showTasks !== false;
  const showHabits = settings.showHabits !== false;
  const tasks = schedule.tasks || [];
  const habits = schedule.habits || [];
  const counts = schedule.counts || {};

  todoPanel.style.display = showTasks || showHabits ? '' : 'none';
  $('todoCount').textContent = `${counts.tasks || 0} 项 · 完成 ${counts.tasksDone || 0}`;

  const taskList = $('tasks');
  const tasksEmpty = $('tasksEmpty');
  if (!showTasks) {
    taskList.style.display = 'none';
    tasksEmpty.style.display = 'none';
  } else if (!tasks.length) {
    taskList.innerHTML = '';
    taskList.style.display = 'none';
    tasksEmpty.style.display = '';
  } else {
    taskList.style.display = '';
    tasksEmpty.style.display = 'none';
    const shown = tasks.slice(0, 5);
    const rest = tasks.length - shown.length;
    const rows = shown.map((item) => {
      const color = QUADRANT_COLORS[item.quadrant] || QUADRANT_COLORS[4];
      const late = item.carriedDays > 0 ? `<span class="task-late">顺延 ${item.carriedDays} 天</span>` : '';
      return `<li class="task">
        <span class="task-dot" style="color:${color};background:${color}"></span>
        <span class="task-title">${escapeHtml(item.title)}</span>
        ${late}
      </li>`;
    });
    if (rest > 0) rows.push(`<li class="task-more">还有 ${rest} 项…</li>`);
    taskList.innerHTML = rows.join('');
  }

  const habitsBox = $('habits');
  if (!showHabits || !habits.length) {
    habitsBox.innerHTML = '';
  } else {
    const done = habits.filter((item) => item.done).length;
    const head = `<div class="habits-head">习惯 · ${done}/${habits.length} 已打卡</div>`;
    const pills = habits.map((item) => `
      <span class="habit${item.done ? ' done' : ''}">
        <span class="habit-mark"></span>
        <span class="habit-title">${escapeHtml(item.title)}</span>
      </span>`).join('');
    habitsBox.innerHTML = head + pills;
  }
}

// ---------------------------------------------------------------------------
// Mascot mood + sign
// ---------------------------------------------------------------------------
function updateMood() {
  const date = now();
  const hour = date.getHours();
  const minutes = hour * 60 + date.getMinutes();
  const schedule = state.schedule || {};
  const current = schedule.current;
  const next = schedule.next;
  let mood = 'awake';

  const nextMinutes = next && next.minutes != null ? next.minutes : null;
  const upcoming = nextMinutes != null && nextMinutes >= minutes && nextMinutes - minutes <= 20;
  if (current && current.status === 'now') {
    mood = 'alert';
  } else if (upcoming) {
    mood = 'alert';
  } else if (hour >= 23 || hour < 6) {
    mood = 'sleepy';
  } else if (schedule.empty && hour >= 21) {
    mood = 'sleepy';
  }

  document.body.dataset.mood = mood;
  state.mood = mood;

  const sign = $('sign');
  const item = current || next;
  if (item && mood !== 'sleepy') {
    sign.classList.add('on');
    $('signTime').textContent = item.time || '待定';
    $('signTitle').textContent = item.title;
    $('signMeta').textContent = item.countdown || '';
  } else {
    sign.classList.remove('on');
  }
}

// ---------------------------------------------------------------------------
// State in
// ---------------------------------------------------------------------------
function applyState(payload) {
  if (!payload) return;
  state.offset = Date.parse(payload.now) - Date.now();
  state.settings = payload.settings || {};
  state.schedule = payload.schedule || null;
  state.weather = payload.weather || null;
  state.scheduleLoaded = payload.todoReadable;

  document.body.dataset.reduceMotion = state.settings.reduceMotion ? 'true' : 'false';
  document.documentElement.style.setProperty('--dim', String(state.settings.dimFactor || 0.88));

  renderClock();
  renderWeather();
  renderSchedule();
  updateMood();

  const source = $('source');
  if (source) {
    const bits = ['天气 · Open-Meteo'];
    bits.push(state.schedule && state.schedule.loaded ? '日程 · 浮光待办' : '日程 · 未连接浮光待办');
    source.textContent = bits.join(' ｜ ');
  }
}

// ---------------------------------------------------------------------------
// "The user is back" detection
// ---------------------------------------------------------------------------
function bindWake() {
  let armed = false;
  let origin = null;

  setTimeout(() => {
    armed = true;
    origin = null;
  }, 1100);

  const wake = (event) => {
    if (!armed) return;
    if (event && event.type === 'mousemove') {
      if (!origin) {
        origin = { x: event.screenX, y: event.screenY };
        return;
      }
      const moved = Math.hypot(event.screenX - origin.x, event.screenY - origin.y);
      if (moved < 5) return;
    }
    window.fuguang.exit();
  };

  window.addEventListener('mousemove', wake, { passive: true });
  window.addEventListener('mousedown', wake, { passive: true });
  window.addEventListener('wheel', wake, { passive: true });
  window.addEventListener('keydown', wake);
  window.addEventListener('touchstart', wake, { passive: true });
  window.addEventListener('contextmenu', (event) => event.preventDefault());
}

// ---------------------------------------------------------------------------
// Mascots
// ---------------------------------------------------------------------------
function injectMascots() {
  const data = window.__MASCOTS;
  if (!data) return;
  const racer = document.getElementById('bangbooRacer');
  const shark = document.getElementById('bangbooShark');
  if (racer && data.racer) racer.innerHTML = data.racer;
  if (shark && data.shark) shark.innerHTML = data.shark;
}

// ---------------------------------------------------------------------------
// Standalone demo (opening index.html directly in a browser)
// ---------------------------------------------------------------------------
function pad2(value) {
  return String(value).padStart(2, '0');
}

function timeOf(offsetMinutes) {
  const date = new Date(Date.now() + offsetMinutes * 60000);
  date.setMinutes(Math.round(date.getMinutes() / 5) * 5);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function demoState() {
  const now = new Date();
  const today = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const hourLabel = (offsetHours) => {
    const date = new Date(now.getTime() + offsetHours * 3600000);
    date.setMinutes(0, 0, 0);
    return `${pad2(date.getHours())}:00`;
  };
  return {
    now: now.toISOString(),
    version: '1.1.0',
    todoReadable: true,
    weather: {
      ok: true,
      data: {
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
          { time: hourLabel(1), temp: 6, icon: 'mostly-clear' },
          { time: hourLabel(2), temp: 5, icon: 'mostly-clear' },
          { time: hourLabel(3), temp: 4, icon: 'cloudy' },
          { time: hourLabel(4), temp: 3, icon: 'cloudy' },
          { time: hourLabel(5), temp: 2, icon: 'clear' },
          { time: hourLabel(6), temp: 1, icon: 'clear' },
        ],
        updatedAt: now.toISOString(),
      },
    },
    schedule: {
      date: today,
      monthDay: `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`,
      weekday: ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][now.getDay()],
      loaded: true,
      empty: false,
      appointments: [
        { id: 'd1', title: '起床后过一遍今天的安排', time: '07:30', minutes: 450, location: '', quadrant: 2, done: true, status: 'done', countdown: '' },
        { id: 'd2', title: '情报学小组汇报', time: timeOf(-12), minutes: 0, location: '学校 · 三教 302', quadrant: 1, done: false, status: 'now', countdown: '已开始 12 分钟' },
        { id: 'd3', title: '和导师讨论选题方向', time: timeOf(150), minutes: 0, location: '线上会议', quadrant: 2, done: false, status: 'next', countdown: '还有 150 分钟' },
        { id: 'd4', title: '背单词 30 个（新）', time: timeOf(300), minutes: 0, location: '', quadrant: 3, done: false, status: 'upcoming', countdown: '' },
      ],
      tasks: [
        { id: 't1', title: '读完 Meta-knowledge 那篇并做批注', quadrant: 1, carriedDays: 0, estimateMinutes: 60 },
        { id: 't2', title: '把上周的访谈录音转成文字', quadrant: 3, carriedDays: 0, estimateMinutes: 30 },
        { id: 't3', title: '整理实验数据表格', quadrant: 2, carriedDays: 1, estimateMinutes: 45 },
        { id: 't4', title: '找导师要推荐信模板', quadrant: 2, carriedDays: 3, estimateMinutes: 0 },
      ],
      habits: [
        { id: 'h1', title: '背单词 30 新 30 旧', time: '20:00', done: true },
        { id: 'h2', title: '跑步 3 公里', time: '07:30', done: false },
        { id: 'h3', title: '睡前不看手机', time: '22:30', done: true },
      ],
      counts: { appointments: 3, appointmentsAll: 4, appointmentsDone: 1, tasks: 4, tasksDone: 1, habits: 3, habitsDone: 2 },
      current: null,
      next: null,
    },
    settings: {
      showWeather: true,
      showSchedule: true,
      showTasks: true,
      showHabits: true,
      showSeconds: true,
      reduceMotion: false,
      dimFactor: 0.88,
      city: { name: '北京·中关村', lat: 39.9836, lon: 116.3165 },
    },
  };
}

function startStandalone() {
  const params = new URLSearchParams(window.location.search);
  const payload = demoState();
  if (params.get('empty') === '1') {
    payload.todoReadable = false;
    payload.schedule = {
      ...payload.schedule,
      appointments: [],
      tasks: [],
      habits: [],
      current: null,
      next: null,
      empty: true,
      loaded: false,
      counts: { appointments: 0, appointmentsAll: 0, appointmentsDone: 0, tasks: 0, tasksDone: 0, habits: 0, habitsDone: 0 },
    };
  } else {
    payload.schedule.current = payload.schedule.appointments.find((item) => item.status === 'now') || null;
    payload.schedule.next = payload.schedule.appointments.find((item) => item.status === 'next') || null;
  }
  applyState(payload);
  if (params.get('freeze') === '1') {
    // freeze the demo state for documentation screenshots
    window.updateMood = () => {};
    window.applyState = () => {};
    const forcedMood = params.get('mood');
    if (forcedMood) document.body.dataset.mood = forcedMood;
    return;
  }
  setInterval(() => {
    const fresh = demoState();
    fresh.schedule.current = fresh.schedule.appointments.find((item) => item.status === 'now') || null;
    fresh.schedule.next = fresh.schedule.appointments.find((item) => item.status === 'next') || null;
    applyState(fresh);
  }, 60000);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function boot() {
  const params = new URLSearchParams(window.location.search);
  state.role = params.get('role') === 'secondary' ? 'secondary' : 'primary';
  document.body.dataset.role = state.role;

  injectMascots();
  setupStars();
  renderClock();
  setInterval(() => {
    renderClock();
    updateMood();
  }, 1000);

  setTimeout(() => {
    const foot = document.querySelector('.foot');
    if (foot) foot.classList.add('faded');
  }, 9000);

  if (window.fuguang) {
    window.fuguang.onState(applyState);
    window.fuguang.ready();
    bindWake();
  } else {
    // opened directly in a browser: show a live demo, never steal input
    document.body.classList.add('standalone');
    startStandalone();
  }
}

boot();
