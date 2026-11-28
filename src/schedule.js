'use strict';

/**
 * Turns the 浮光待办 data file (%APPDATA%\FuguangTodo\data.json) into the small
 * "today" model the screensaver paints. Pure functions only: the test suite
 * runs them without Electron.
 */

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const QUADRANT_NAMES = ['', '重要且紧急', '重要不紧急', '紧急不重要', '不重要不紧急'];

function pad2(value) {
  return String(value).padStart(2, '0');
}

function todayKey(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function monthDay(now = new Date()) {
  return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
}

function weekday(now = new Date()) {
  return WEEKDAYS[now.getDay()] || '';
}

/** "09:30" -> 570; anything unparsable -> null. */
function minutesOf(hhmm) {
  const match = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(hhmm == null ? '' : hhmm));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** Whole days between two YYYY-MM-DD keys (b - a). */
function daysBetween(aKey, bKey) {
  const toUtc = (key) => {
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!parts) return null;
    return Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  };
  const a = toUtc(aKey);
  const b = toUtc(bKey);
  if (a == null || b == null) return 0;
  return Math.round((b - a) / 86400000);
}

function timeText(minutes) {
  if (minutes == null) return '';
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

function cleanTitle(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

function isDone(item) {
  return Boolean(item && item.done === true);
}

/**
 * @param {object|null} data  parsed 浮光待办 data.json (may be null / truncated)
 * @param {Date} now
 */
function buildSchedule(data, now = new Date()) {
  const today = todayKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const source = data && typeof data === 'object' ? data : {};
  const appointmentsRaw = Array.isArray(source.appointments) ? source.appointments : [];
  const tasksRaw = Array.isArray(source.tasks) ? source.tasks : [];
  const habitsRaw = Array.isArray(source.habits) ? source.habits : [];

  // ---- appointments of today -------------------------------------------------
  const appointments = appointmentsRaw
    .filter((item) => item && item.date === today && cleanTitle(item.title))
    .map((item) => {
      const minutes = minutesOf(item.time);
      return {
        id: String(item.id || ''),
        title: cleanTitle(item.title),
        time: minutes == null ? '' : timeText(minutes),
        minutes,
        location: cleanTitle(item.location),
        note: cleanTitle(item.note),
        quadrant: Number(item.quadrant) || 2,
        done: isDone(item),
        status: 'upcoming',
        countdown: '',
      };
    })
    .sort((a, b) => {
      if (a.minutes == null && b.minutes == null) return a.title.localeCompare(b.title, 'zh');
      if (a.minutes == null) return 1;
      if (b.minutes == null) return -1;
      if (a.minutes !== b.minutes) return a.minutes - b.minutes;
      return a.title.localeCompare(b.title, 'zh');
    });

  // the one happening right now (a 45 minute window), then the next future one
  let current = null;
  let next = null;
  for (const item of appointments) {
    if (item.done || item.minutes == null) continue;
    if (nowMinutes >= item.minutes && nowMinutes < item.minutes + 45) {
      item.status = 'now';
      item.countdown = `已开始 ${Math.max(1, nowMinutes - item.minutes)} 分钟`;
      if (!current) current = item;
    }
  }
  for (const item of appointments) {
    if (item.done || item.minutes == null || item.status === 'now') continue;
    if (!next && item.minutes >= nowMinutes) {
      item.status = 'next';
      item.countdown = `还有 ${item.minutes - nowMinutes} 分钟`;
      next = item;
    }
  }
  for (const item of appointments) {
    if (item.done) item.status = 'done';
    else if (item.status === 'upcoming' && item.minutes != null && item.minutes < nowMinutes) {
      item.status = 'past';
      item.countdown = '已过';
    }
  }

  // ---- tasks: today's plan plus unfinished work carried over -----------------
  const tasks = tasksRaw
    .filter((item) => {
      if (!item || !cleanTitle(item.title) || isDone(item)) return false;
      // only today and earlier: a task dated tomorrow is not today's problem
      return daysBetween(item.date, today) >= 0;
    })
    .map((item) => {
      const age = daysBetween(item.date, today);
      return {
        id: String(item.id || ''),
        title: cleanTitle(item.title),
        quadrant: Number(item.quadrant) || 2,
        estimateMinutes: Number(item.estimateMinutes) || 0,
        carriedDays: age > 0 ? age : 0,
        today: age === 0,
      };
    })
    .sort((a, b) => {
      if (a.carriedDays !== b.carriedDays) return b.carriedDays - a.carriedDays;
      if (a.quadrant !== b.quadrant) return a.quadrant - b.quadrant;
      return a.title.localeCompare(b.title, 'zh');
    });

  const doneToday = tasksRaw.filter((item) => item && item.date === today && isDone(item)).length;

  // ---- habits ---------------------------------------------------------------
  const habits = habitsRaw
    .filter((item) => item && cleanTitle(item.title))
    .map((item) => {
      const checkins = item.checkins && typeof item.checkins === 'object' ? item.checkins : {};
      return {
        id: String(item.id || ''),
        title: cleanTitle(item.title),
        time: cleanTitle(item.time),
        done: Boolean(checkins[today]),
      };
    })
    .sort((a, b) => {
      const am = minutesOf(a.time);
      const bm = minutesOf(b.time);
      if (am == null && bm == null) return a.title.localeCompare(b.title, 'zh');
      if (am == null) return 1;
      if (bm == null) return -1;
      return am - bm;
    });

  const openAppointments = appointments.filter((item) => !item.done);
  const counts = {
    appointments: openAppointments.length,
    appointmentsAll: appointments.length,
    appointmentsDone: appointments.filter((item) => item.done).length,
    tasks: tasks.length,
    tasksDone: doneToday,
    tasksEstimatedMinutes: tasks.reduce((sum, item) => sum + (item.estimateMinutes || 0), 0),
    habits: habits.length,
    habitsDone: habits.filter((item) => item.done).length,
  };

  const empty = appointments.length === 0 && tasks.length === 0 && habits.length === 0;

  return {
    date: today,
    monthDay: monthDay(now),
    weekday: weekday(now),
    appointments,
    tasks,
    habits,
    counts,
    current,
    next,
    empty,
    loaded: Boolean(data && typeof data === 'object' && Array.isArray(source.appointments)),
  };
}

/** Reads the "HH:MM" of the item shown on the mascot's little sign, if any. */
function signText(schedule) {
  const item = schedule && (schedule.current || schedule.next);
  if (!item) return '';
  if (item.status === 'now') return `现在 ${item.time} ${item.title}`;
  return `下一项 ${item.time} ${item.title}`;
}

module.exports = {
  WEEKDAYS,
  QUADRANT_NAMES,
  todayKey,
  monthDay,
  weekday,
  minutesOf,
  daysBetween,
  timeText,
  buildSchedule,
  signText,
};
