'use strict';

/**
 * Turns today's appointments + tasks into a timetable: a suggested order and
 * clock slots that fit between the fixed appointments.
 *
 * Rules (deliberately simple and explainable):
 *  - fixed appointments are immovable blocks (45 min, plus a 10 min walk-in
 *    buffer before each one);
 *  - unfinished tasks are ranked 重要紧急 > 重要 > 紧急 > 其他, older carried-over
 *    work first, then longer estimates first (hard things early);
 *  - a task goes into the earliest gap that fits its estimate (default 30 min,
 *    capped at 120); anything that cannot fit is reported as 未排入 instead of
 *    being silently squeezed in;
 *  - after 90 minutes of planned focus a 10 minute break is inserted.
 */

const QUADRANT_WEIGHT = { 1: 4, 2: 3, 3: 2, 4: 1 };
const DEFAULT_OPTIONS = {
  workdayEnd: '22:00',
  dayStart: '08:00',
  defaultTaskMinutes: 30,
  maxTaskMinutes: 120,
  minTaskMinutes: 15,
  appointmentMinutes: 45,
  bufferBeforeAppointment: 10,
  breakAfterMinutes: 90,
  breakMinutes: 10,
  minSlotMinutes: 15,
  roundTo: 5,
};

function pad2(value) {
  return String(value).padStart(2, '0');
}

function clock(minutes) {
  const value = Math.max(0, Math.min(24 * 60, Math.round(minutes)));
  return `${pad2(Math.floor(value / 60))}:${pad2(value % 60)}`;
}

function parseClock(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(text || '').trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function roundUp(minutes, step) {
  return Math.ceil(minutes / step) * step;
}

function taskMinutes(task, options) {
  const estimate = Number(task.estimateMinutes) || 0;
  if (!estimate) return options.defaultTaskMinutes;
  return Math.max(options.minTaskMinutes, Math.min(options.maxTaskMinutes, Math.round(estimate / 5) * 5));
}

function taskScore(task) {
  const weight = QUADRANT_WEIGHT[Number(task.quadrant)] || 1;
  const carried = Math.min(Number(task.carriedDays) || 0, 10);
  const estimate = Math.min(Number(task.estimateMinutes) || 0, 180);
  return weight * 1000 + carried * 12 + estimate * 0.2;
}

/**
 * @param {object} schedule  buildSchedule() result
 * @param {Date} now
 * @param {object} options
 */
function buildPlan(schedule, now = new Date(), options = {}) {
  const opts = { ...DEFAULT_OPTIONS };
  for (const key of Object.keys(DEFAULT_OPTIONS)) {
    if (options[key] != null) {
      opts[key] = typeof DEFAULT_OPTIONS[key] === 'number' ? Number(options[key]) : options[key];
    }
  }
  if (!Number.isFinite(opts.defaultTaskMinutes) || opts.defaultTaskMinutes <= 0) {
    opts.defaultTaskMinutes = DEFAULT_OPTIONS.defaultTaskMinutes;
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const endMinutes = parseClock(opts.workdayEnd) || 22 * 60;
  const dayStart = parseClock(opts.dayStart) || 8 * 60;
  let cursorLimit = Math.max(nowMinutes, dayStart);
  cursorLimit = roundUp(cursorLimit, opts.roundTo);

  const appointments = (schedule && schedule.appointments ? schedule.appointments : [])
    .filter((item) => item && !item.done && item.minutes != null)
    .map((item) => ({
      kind: 'appointment',
      id: item.id,
      title: item.title,
      quadrant: item.quadrant,
      time: item.time,
      start: Math.round(item.minutes / opts.roundTo) * opts.roundTo,
      end: Math.round(item.minutes / opts.roundTo) * opts.roundTo + opts.appointmentMinutes,
      status: 'later',
    }))
    .sort((a, b) => a.start - b.start);

  const tasks = (schedule && schedule.tasks ? schedule.tasks : [])
    .map((task, index) => ({
      kind: 'task',
      id: task.id || `task-${index}`,
      title: task.title,
      quadrant: Number(task.quadrant) || 4,
      carriedDays: Number(task.carriedDays) || 0,
      estimateMinutes: Number(task.estimateMinutes) || 0,
      minutes: taskMinutes(task, opts),
      score: taskScore(task),
      status: 'later',
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.title.localeCompare(b.title, 'zh');
    });

  // ---- busy blocks (appointments plus the walk-in buffer) --------------------
  const busy = appointments
    .map((item) => ({ start: item.start - opts.bufferBeforeAppointment, end: item.end }))
    .filter((block) => block.end > cursorLimit)
    .sort((a, b) => a.start - b.start);

  // ---- free gaps inside the working window ---------------------------------
  const gaps = [];
  let cursor = cursorLimit;
  for (const block of busy) {
    const start = Math.max(block.start, cursor);
    if (start > cursor) gaps.push([cursor, Math.min(start, endMinutes)]);
    cursor = Math.max(cursor, block.end);
    if (cursor >= endMinutes) break;
  }
  if (cursor < endMinutes) gaps.push([cursor, endMinutes]);
  const usableGaps = gaps.filter((gap) => gap[1] - gap[0] >= opts.minSlotMinutes);

  // ---- place tasks greedily -------------------------------------------------
  const placed = [];
  const pending = tasks.slice();
  let focusRun = 0;

  for (const [gapStart, gapEnd] of usableGaps) {
    let at = gapStart;
    while (at < gapEnd && pending.length) {
      if (focusRun >= opts.breakAfterMinutes && gapEnd - at >= opts.breakMinutes) {
        placed.push({
          kind: 'break',
          title: '喘口气',
          start: at,
          end: at + opts.breakMinutes,
          minutes: opts.breakMinutes,
          status: 'later',
        });
        at += opts.breakMinutes;
        focusRun = 0;
        continue;
      }

      const remaining = gapEnd - at;
      const index = pending.findIndex((task) => task.minutes <= remaining);
      if (index < 0) break;

      const [task] = pending.splice(index, 1);
      placed.push({
        kind: 'task',
        id: task.id,
        title: task.title,
        quadrant: task.quadrant,
        carriedDays: task.carriedDays,
        estimateMinutes: task.estimateMinutes,
        start: at,
        end: at + task.minutes,
        minutes: task.minutes,
        status: 'later',
      });
      focusRun += task.minutes;
      at += task.minutes;
    }
  }

  // ---- merge, mark statuses -------------------------------------------------
  const items = [...appointments, ...placed].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return a.kind === 'appointment' ? -1 : 1;
  });

  let nextMarked = false;
  for (const item of items) {
    if (nowMinutes >= item.start && nowMinutes < item.end) {
      item.status = 'now';
    } else if (item.end <= nowMinutes) {
      item.status = 'past';
    } else if (!nextMarked) {
      item.status = 'next';
      nextMarked = true;
    } else {
      item.status = 'later';
    }
  }

  const plannedTasks = items.filter((item) => item.kind === 'task');
  plannedTasks.forEach((item, index) => {
    item.order = index + 1;
  });

  const scheduledMinutes = plannedTasks.reduce((sum, item) => sum + item.minutes, 0);
  const nextItem = items.find((item) => item.status === 'now') || items.find((item) => item.status === 'next') || null;

  return {
    items,
    unscheduled: pending.map((task) => ({
      id: task.id,
      title: task.title,
      quadrant: task.quadrant,
      carriedDays: task.carriedDays,
      minutes: task.minutes,
    })),
    nowMinutes,
    workdayEnd: clock(endMinutes),
    stats: {
      taskCount: plannedTasks.length,
      totalTaskCount: tasks.length,
      scheduledMinutes,
      unscheduledCount: pending.length,
      firstTask: plannedTasks[0] || null,
      breaks: items.filter((item) => item.kind === 'break').length,
    },
    next: nextItem,
    empty: items.length === 0,
  };
}

const api = {
  QUADRANT_WEIGHT,
  DEFAULT_OPTIONS,
  buildPlan,
  clock,
  parseClock,
  taskMinutes,
  taskScore,
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
// the standalone preview page loads this file directly with a <script> tag
if (typeof window !== 'undefined') window.__PLAN = api;
