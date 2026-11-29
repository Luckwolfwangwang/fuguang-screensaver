'use strict';

/**
 * The screensaver scene. The main process pushes one state object (settings,
 * today's schedule, the auto-plan and the weather); this file only paints it
 * and watches for the "user is back" input. Everything painted here is static
 * CSS except the two jelly animations, so an idle laptop stays quiet.
 */

const QUADRANT_COLORS = { 1: 'var(--q1)', 2: 'var(--q2)', 3: 'var(--q3)', 4: 'var(--q4)' };
const WEEKDAYS_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const WEEKDAYS_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const state = {
  role: 'primary',
  settings: null,
  schedule: null,
  weather: null,
  offset: 0,
};

const $ = (id) => document.getElementById(id);

function pad2(value) {
  return String(value).padStart(2, '0');
}

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function now() {
  return new Date(Date.now() + state.offset);
}

function clockText(totalMinutes) {
  const minutes = Math.max(0, Math.min(24 * 60 - 1, Math.round(Number(totalMinutes) || 0)));
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

// ---------------------------------------------------------------------------
// Weather icons (single-colour line art, currently-colored by CSS)
// ---------------------------------------------------------------------------
const CLOUD = 'M6.4 17.6h10.9a3.5 3.5 0 0 0 .2-7 4.9 4.9 0 0 0-9.3-1.1 3.9 3.9 0 0 0-1.8 8.1z';
const CLOUD_SMALL = 'M8.4 17.4h9.2a2.9 2.9 0 0 0 .1-5.8 4 4 0 0 0-7.6-.9 3.2 3.2 0 0 0-1.7 6.7z';

function sun(cx = 12, cy = 12, scale = 1) {
  const rays = [
    [0, -5.6, 0, -4], [0, 5.6, 0, 4], [-5.6, 0, -4, 0], [5.6, 0, 4, 0],
    [-3.9, -3.9, -2.8, -2.8], [3.9, 3.9, 2.8, 2.8], [-3.9, 3.9, -2.8, 2.8], [3.9, -3.9, 2.8, -2.8],
  ];
  return `<circle cx="${cx}" cy="${cy}" r="${3.6 * scale}"/>`
    + rays.map(([x1, y1, x2, y2]) => `<path d="M${cx + x1} ${cy + y1}L${cx + x2} ${cy + y2}"/>`).join('');
}

function iconMarkup(icon, night) {
  switch (icon) {
    case 'clear':
      return night
        ? '<path d="M15.4 3.4a7.7 7.7 0 1 0 5.2 12.9 8.7 8.7 0 0 1-5.2-12.9z"/>'
        : sun();
    case 'mostly-clear':
      return night
        ? '<path d="M14.6 3.6a7.2 7.2 0 1 0 4.8 12.1 8.2 8.2 0 0 1-4.8-12.1z"/><path d="M17.4 4.2l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z"/>'
        : `${sun(9.4, 9.4, 0.78)}<path d="${CLOUD_SMALL}"/>`;
    case 'partly-cloudy':
      return `${sun(8.6, 8.4, 0.72)}<path d="${CLOUD_SMALL}"/>`;
    case 'cloudy':
      return `<path d="${CLOUD}" opacity="0.55"/><path d="${CLOUD_SMALL}"/>`;
    case 'fog':
      return `<path d="${CLOUD}" opacity="0.85"/><path d="M6 19.4h5.4M13.2 19.4h4.8M8.4 21.4h7.4" opacity="0.7"/>`;
    case 'drizzle':
      return `<path d="${CLOUD}" opacity="0.9"/><path d="M8.6 19.2v1.4M12 19.2v1.4M15.4 19.2v1.4"/>`;
    case 'rain':
      return `<path d="${CLOUD}" opacity="0.9"/><path d="M8.2 19l-1 2.6M12 19l-1 2.6M15.8 19l-1 2.6"/>`;
    case 'snow':
      return `<path d="${CLOUD}" opacity="0.9"/><path d="M8.4 19.4v2.4M7.3 20.6h2.2M12 19.4v2.4M10.9 20.6h2.2M15.6 19.4v2.4M14.5 20.6h2.2"/>`;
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
// Clock
// ---------------------------------------------------------------------------
const PERIODS = [
  [5, '凌晨'], [8, '早上'], [11, '上午'], [13, '中午'], [17, '下午'], [19, '傍晚'], [23, '晚上'], [24, '深夜'],
];

function periodText(hour) {
  for (const [limit, label] of PERIODS) {
    if (hour < limit) return label;
  }
  return '深夜';
}

function dateStamp(date) {
  return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`;
}

function renderClock() {
  const date = now();
  const settings = state.settings || {};
  $('clockHour').textContent = pad2(date.getHours());
  $('clockMinute').textContent = pad2(date.getMinutes());
  $('clockSeconds').textContent = settings.showSeconds === false ? '' : pad2(date.getSeconds());
  $('dateText').textContent = dateStamp(date);
  $('weekdayText').textContent = WEEKDAYS_EN[date.getDay()];
  $('periodText').textContent = periodText(date.getHours());
  $('topDate').textContent = `${dateStamp(date)} ${WEEKDAYS_EN[date.getDay()]}`;
  document.body.dataset.theme = date.getHours() >= 19 || date.getHours() < 6 ? 'night' : 'day';
}

// ---------------------------------------------------------------------------
// Weather
// ---------------------------------------------------------------------------
function renderWeather() {
  const card = $('weatherCard');
  const settings = state.settings || {};
  if (settings.showWeather === false) {
    card.style.display = 'none';
    return;
  }
  card.style.display = '';

  const city = settings.city && settings.city.name ? settings.city.name : '北京·中关村';
  $('weatherCity').textContent = city.toUpperCase ? city : city;
  document.querySelector('.weather-hours').innerHTML = '';

  const weather = state.weather;
  if (!weather || !weather.ok) {
    $('weatherIcon').innerHTML = iconSvg('cloudy', false);
    $('weatherTemp').textContent = '--°';
    $('weatherLabel').textContent = 'SIGNAL LOST';
    $('weatherRange').textContent = weather && weather.error ? weather.error.slice(0, 22) : '正在获取';
    $('weatherMeta').textContent = '// 20 SEC AUTO RETRY';
    document.querySelector('.weather-hours').innerHTML = '';
    return;
  }

  const data = weather.data;
  $('weatherIcon').innerHTML = iconSvg(data.icon, data.night);
  $('weatherTemp').textContent = `${data.temp}°`;
  $('weatherLabel').textContent = data.label.toUpperCase();
  $('weatherRange').textContent = `H ${data.high}° / L ${data.low}°`;
  document.querySelector('.weather-hours').innerHTML = (data.hourly || []).map((hour) => `
    <div class="weather-hour">
      <span>${esc(hour.time)}</span>
      ${iconSvg(hour.icon, false)}
      <span class="hour-temp">${hour.temp}°</span>
    </div>`).join('');

  const bits = [`FEELS ${data.feels}°`];
  if (data.sunrise && data.sunset) bits.push(`RISE ${data.sunrise} SET ${data.sunset}`);
  if (weather.stale) bits.push('OFFLINE CACHE');
  $('weatherMeta').textContent = `// ${bits.join('  /  ')}`;
}

// ---------------------------------------------------------------------------
// Timetable
// ---------------------------------------------------------------------------
const MAX_ROWS = 8;

function rowColor(item) {
  if (item.kind === 'appointment') return 'var(--orange)';
  if (item.kind === 'break') return 'transparent';
  return QUADRANT_COLORS[item.quadrant] || 'var(--q4)';
}

function planRow(item) {
  const order = item.kind === 'task'
    ? `<span class="row-order">${pad2(item.order)}</span>`
    : item.kind === 'appointment'
      ? '<span class="row-order fixed">★</span>'
      : '<span class="row-order">··</span>';

  const chips = [];
  if (item.kind === 'appointment') chips.push('<i class="chip">FIXED</i>');
  if (item.kind === 'task' && item.quadrant) chips.push(`<i class="chip q${item.quadrant}">Q${item.quadrant}</i>`);
  if (item.kind === 'break') chips.push('<i class="chip">BREAK</i>');
  if (item.carriedDays > 0) chips.push(`<i class="chip late">顺延 ${item.carriedDays} 天</i>`);
  if (item.status === 'now') chips.push('<i class="chip now">NOW</i>');
  if (item.status === 'past') chips.push('<i class="chip">已过</i>');

  const minutes = item.minutes || (item.end - item.start);
  const dotStyle = item.kind === 'break' ? '' : ` style="background:${rowColor(item)}"`;

  return `<li class="row kind-${item.kind} st-${item.status}">
    ${order}
    <span class="row-time">${clockText(item.start)}<small>– ${clockText(item.end)}</small></span>
    <span class="row-dot"><i${dotStyle}></i></span>
    <span class="row-body">
      <span class="row-title">${esc(item.title)}</span>
      <span class="row-chips">${chips.join('')}</span>
    </span>
    <span class="row-min">${minutes}m</span>
  </li>`;
}

function unscheduledRow(task, index) {
  const chips = [];
  if (task.quadrant) chips.push(`<i class="chip q${task.quadrant}">Q${task.quadrant}</i>`);
  if (task.carriedDays > 0) chips.push(`<i class="chip late">顺延 ${task.carriedDays} 天</i>`);
  chips.push('<i class="chip">未排入</i>');
  return `<li class="row kind-task st-later is-late">
    <span class="row-order">${pad2(index + 1)}</span>
    <span class="row-time">—<small>未排入</small></span>
    <span class="row-dot"><i style="background:${QUADRANT_COLORS[task.quadrant] || 'var(--q4)'}"></i></span>
    <span class="row-body">
      <span class="row-title">${esc(task.title)}</span>
      <span class="row-chips">${chips.join('')}</span>
    </span>
    <span class="row-min">${task.minutes}m</span>
  </li>`;
}

function renderPlan() {
  const settings = state.settings || {};
  const schedule = state.schedule;
  const plan = schedule && schedule.plan;
  const date = now();
  $('planDate').textContent = dateStamp(date);

  if (settings.showSchedule === false || !plan) {
    $('rows').innerHTML = '';
    $('planEmpty').classList.add('on');
    $('planMeta').textContent = '已排 0 项';
    $('planFoot').innerHTML = '';
    $('statTasks').textContent = '0';
    $('statFocus').textContent = '0h00';
    return;
  }

  const items = plan.items || [];
  const unscheduled = plan.unscheduled || [];
  const pending = plan.stats.taskCount + unscheduled.length;

  $('statTasks').textContent = String(pending);
  const focus = plan.stats.scheduledMinutes;
  $('statFocus').textContent = `${Math.floor(focus / 60)}h${pad2(focus % 60)}`;

  const visible = items.slice(0, MAX_ROWS);
  const extra = unscheduled.slice(0, Math.max(0, MAX_ROWS - visible.length));
  const rowsHtml = visible.map(planRow).join('') + extra.map(unscheduledRow).join('');
  $('rows').innerHTML = rowsHtml;
  $('planEmpty').classList.toggle('on', !rowsHtml.length);

  if (items.length) {
    $('planMeta').textContent = `已排 ${plan.stats.taskCount} 项 · 专注 ${Math.floor(focus / 60)}h${pad2(focus % 60)}m`
      + (unscheduled.length ? ` · 另 ${unscheduled.length} 项未排入` : '');
  } else if (unscheduled.length) {
    $('planMeta').textContent = `已过 ${plan.workdayEnd} · 待办 ${unscheduled.length} 项待安排`;
  } else {
    $('planMeta').textContent = '空闲日';
  }

  const notes = [];
  if (items.length && unscheduled.length) {
    notes.push(`<b>${unscheduled.length} 项没排进时间表</b> · 时间不够或超出计划结束时间`);
  } else if (!items.length && unscheduled.length) {
    notes.push(`<b>今天的时间表已结束</b>（${plan.workdayEnd}），下面是还没做的 ${unscheduled.length} 项`);
  }
  if (items.length > MAX_ROWS) notes.push(`还有 ${items.length - MAX_ROWS} 项，等下一轮`);
  if (unscheduled.length > extra.length) notes.push(`另有 ${unscheduled.length - extra.length} 项未排入，下一屏再看`);
  if (plan.stats.firstTask) notes.push(`先做 <b>${esc(plan.stats.firstTask.title)}</b>`);
  if (plan.stats.breaks) notes.push(`${plan.stats.breaks} 次休息已排好`);
  $('planFoot').innerHTML = notes.join('<br>');

  // the little paper sticker on the mascots says what is next
  const next = plan.next;
  const bubble = $('bubble');
  if (next) {
    bubble.classList.add('on');
    $('bubbleTag').textContent = next.status === 'now' ? 'NOW' : next.kind === 'appointment' ? 'NEXT · FIXED' : 'NEXT';
    $('bubbleText').textContent = `${clockText(next.start)} ${next.title}`;
  } else {
    bubble.classList.remove('on');
  }
}

// ---------------------------------------------------------------------------
// Mood
// ---------------------------------------------------------------------------
function updateMood() {
  const date = now();
  const hour = date.getHours();
  const minutes = hour * 60 + date.getMinutes();
  const plan = (state.schedule && state.schedule.plan) || null;
  const items = (plan && plan.items) || [];
  let mood = 'awake';

  const current = items.find((item) => item.status === 'now');
  const nextFixed = items.find((item) => item.kind === 'appointment' && item.start >= minutes);
  const soonFixed = nextFixed && nextFixed.start - minutes <= 20;

  if (current) mood = 'alert';
  else if (soonFixed) mood = 'alert';
  else if (hour >= 23 || hour < 6) mood = 'sleepy';
  else if (!items.length && hour >= 21) mood = 'sleepy';

  document.body.dataset.mood = mood;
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

  if (payload.version) $('version').textContent = `v${payload.version}`;
  document.body.dataset.reduceMotion = state.settings.reduceMotion ? 'true' : 'false';
  document.documentElement.style.setProperty('--dim', String(state.settings.dimFactor || 0.9));

  renderClock();
  renderWeather();
  renderPlan();
  updateMood();

  const source = $('source');
  if (source) {
    source.textContent = `WEATHER / OPEN-METEO ${state.weather && state.weather.ok ? 'LIVE' : 'OFFLINE'} · PLAN / ${state.schedule && state.schedule.loaded ? '浮光待办' : '未连接浮光待办'}`;
  }
}

// ---------------------------------------------------------------------------
// "User is back" detection
// ---------------------------------------------------------------------------
let armOverlay = () => {};

function bindWake() {
  // The overlay window is reused between shows, so the "ignore the input that
  // opened it" window has to be re-armed on every show by the main process.
  let armedUntil = Date.now() + 1400;
  let origin = null;

  const arm = () => {
    armedUntil = Date.now() + 1400;
    origin = null;
  };
  armOverlay = arm;
  arm();

  const wake = (event) => {
    if (Date.now() < armedUntil) return;
    if (event && event.type === 'mousemove') {
      if (!origin) {
        origin = { x: event.screenX, y: event.screenY };
        return;
      }
      if (Math.hypot(event.screenX - origin.x, event.screenY - origin.y) < 5) return;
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
// Standalone demo (opening index.html in a browser / docs screenshots)
// ---------------------------------------------------------------------------
function demoState() {
  const date = new Date();
  const today = dateStamp(date);
  const at = (offset) => {
    const value = new Date(date.getTime() + offset * 60000);
    value.setMinutes(Math.round(value.getMinutes() / 5) * 5);
    return `${pad2(value.getHours())}:${pad2(value.getMinutes())}`;
  };
  const clockToMinutes = (text) => {
    const [h, m] = String(text).split(':').map(Number);
    return h * 60 + m;
  };
  const appointments = [
    { id: 'd0', title: '起床后过一遍今天的安排', date: today, time: '07:30', minutes: 450, quadrant: 2, done: true, status: 'done' },
    { id: 'd1', title: '情报学小组汇报', date: today, time: at(-15), minutes: clockToMinutes(at(-15)), quadrant: 1, location: '学校 · 三教 302', done: false, status: 'now' },
    { id: 'd2', title: '和导师讨论选题方向', date: today, time: '16:30', minutes: clockToMinutes('16:30'), quadrant: 2, location: '线上会议', done: false, status: 'next' },
    { id: 'd3', title: '背单词 30 个（新）', date: today, time: '21:30', minutes: clockToMinutes('21:30'), quadrant: 3, done: false, status: 'upcoming' },
  ];
  const tasks = [
    { id: 't1', title: '读完 Meta-knowledge 那篇并做批注', quadrant: 1, estimateMinutes: 60, carriedDays: 0 },
    { id: 't2', title: '把上周的访谈录音转成文字', quadrant: 3, estimateMinutes: 30, carriedDays: 0 },
    { id: 't3', title: '整理实验数据表格', quadrant: 2, estimateMinutes: 45, carriedDays: 1 },
    { id: 't4', title: '找导师要推荐信模板', quadrant: 2, estimateMinutes: 0, carriedDays: 3 },
  ];

  const schedule = {
    date: today,
    loaded: true,
    appointments,
    tasks,
    habits: [],
    counts: { appointments: 3, tasks: 4, tasksDone: 1, habits: 0, habitsDone: 0 },
    empty: false,
  };
  const buildPlan = window.__PLAN && window.__PLAN.buildPlan;
  schedule.plan = buildPlan
    ? buildPlan(schedule, date, { workdayEnd: '22:00', defaultTaskMinutes: 30 })
    : null;

  return {
    now: date.toISOString(),
    version: '1.2.4',
    todoReadable: true,
    schedule,
    weather: {
      ok: true,
      data: {
        temp: 6, feels: 3, label: '大部晴', icon: 'mostly-clear', night: false,
        high: 12, low: -1, sunrise: '07:12', sunset: '16:52',
        hourly: [
          { time: at(60), temp: 6, icon: 'mostly-clear' },
          { time: at(120), temp: 5, icon: 'mostly-clear' },
          { time: at(180), temp: 4, icon: 'cloudy' },
          { time: at(240), temp: 3, icon: 'cloudy' },
          { time: at(300), temp: 2, icon: 'clear' },
          { time: at(360), temp: 1, icon: 'clear' },
        ],
        updatedAt: date.toISOString(),
      },
    },
    settings: {
      showWeather: true,
      showSchedule: true,
      showSeconds: true,
      reduceMotion: false,
      dimFactor: 0.9,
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
      plan: { items: [], unscheduled: [], stats: { taskCount: 0, totalTaskCount: 0, scheduledMinutes: 0, unscheduledCount: 0, breaks: 0, firstTask: null }, next: null, empty: true },
    };
  }
  if (params.get('late') === '1' && window.__PLAN) {
    // preview the "after the plan end" state for screenshots
    payload.schedule.plan = window.__PLAN.buildPlan(payload.schedule, new Date(), {
      workdayEnd: '00:30',
      defaultTaskMinutes: 30,
    });
  }
  applyState(payload);
  if (params.get('freeze') === '1') {
    window.updateMood = () => {};
    window.applyState = () => {};
    const forced = params.get('mood');
    if (forced) document.body.dataset.mood = forced;
    return;
  }
  setInterval(() => applyState(demoState()), 60000);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function watchMascotImages() {
  for (const img of document.querySelectorAll('.mascot img')) {
    const mark = () => img.classList.add('missing');
    if (img.complete && img.naturalWidth === 0) mark();
    img.addEventListener('error', mark);
  }
}

function boot() {
  watchMascotImages();
  const params = new URLSearchParams(window.location.search);
  state.role = params.get('role') === 'secondary' ? 'secondary' : 'primary';
  document.body.dataset.role = state.role;

  renderClock();
  setInterval(() => {
    renderClock();
    updateMood();
  }, 1000);

  setTimeout(() => {
    const hint = $('hint');
    if (hint) hint.classList.add('faded');
  }, 9000);

  if (window.fuguang) {
    window.fuguang.onState(applyState);
    window.fuguang.ready();
    bindWake();
    if (window.fuguang.onArm) window.fuguang.onArm(() => armOverlay());
  } else {
    startStandalone();
  }
}

boot();
