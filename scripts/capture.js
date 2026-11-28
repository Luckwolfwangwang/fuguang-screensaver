'use strict';

/**
 * Starts the real Electron app in capture mode, seeds demo data in throwaway
 * folders and writes docs/preview-*.png. Run with `npm run capture`.
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CAPTURE_DATA = path.join(ROOT, '.capture-data');
const CAPTURE_TODO = path.join(ROOT, '.capture-todo');

// Prefer an explicit path (useful when this project has no node_modules yet).
function findElectron() {
  if (process.env.FUGUANG_ELECTRON_PATH && fs.existsSync(process.env.FUGUANG_ELECTRON_PATH)) {
    return process.env.FUGUANG_ELECTRON_PATH;
  }
  try {
    const resolved = require('electron');
    if (typeof resolved === 'string' && fs.existsSync(resolved)) return resolved;
  } catch {
    /* not installed here */
  }
  const candidate = path.join(ROOT, '..', 'fuguang-todo', 'node_modules', 'electron', 'dist', 'electron.exe');
  return fs.existsSync(candidate) ? candidate : '';
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function hhmm(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dayKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function demoData() {
  const now = new Date();
  const today = dayKey(now);
  const started = new Date(now.getTime() - 12 * 60 * 1000);
  const soon = new Date(now.getTime() + 150 * 60 * 1000);
  const evening = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const earlier = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

  return {
    schema: 1,
    createdAt: new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000).toISOString(),
    settings: {},
    appointments: [
      {
        id: 'appointment_demo_done',
        title: '起床后过一遍今天的安排',
        date: today,
        time: '07:30',
        quadrant: 2,
        location: '',
        note: '',
        done: true,
        doneAt: new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString(),
        createdAt: now.toISOString(),
      },
      {
        id: 'appointment_demo_now',
        title: '情报学小组汇报',
        date: today,
        time: hhmm(started),
        quadrant: 1,
        location: '学校 · 三教 302',
        note: '主讲人，提前十分钟到场',
        done: false,
        doneAt: null,
        createdAt: now.toISOString(),
      },
      {
        id: 'appointment_demo_next',
        title: '和导师讨论选题方向',
        date: today,
        time: hhmm(soon),
        quadrant: 2,
        location: '线上会议',
        note: '',
        done: false,
        doneAt: null,
        createdAt: now.toISOString(),
      },
      {
        id: 'appointment_demo_late',
        title: '背单词 30 个（新）',
        date: today,
        time: hhmm(evening),
        quadrant: 3,
        location: '',
        note: '',
        done: false,
        doneAt: null,
        createdAt: now.toISOString(),
      },
      {
        id: 'appointment_demo_tomorrow',
        title: '明天的组会',
        date: dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000)),
        time: '10:00',
        quadrant: 1,
        location: '线上',
        note: '',
        done: false,
        doneAt: null,
        createdAt: now.toISOString(),
      },
    ],
    tasks: [
      {
        id: 'task_demo_1',
        title: '读完 Meta-knowledge 那篇并做批注',
        note: '',
        quadrant: 1,
        estimateMinutes: 60,
        date: today,
        originDate: today,
        done: false,
        doneAt: null,
        completedLateDays: 0,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: 'task_demo_2',
        title: '把上周的访谈录音转成文字',
        note: '',
        quadrant: 3,
        estimateMinutes: 30,
        date: today,
        originDate: today,
        done: false,
        doneAt: null,
        completedLateDays: 0,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: 'task_demo_3',
        title: '整理实验数据表格',
        note: '',
        quadrant: 2,
        estimateMinutes: 45,
        date: dayKey(yesterday),
        originDate: dayKey(yesterday),
        done: false,
        doneAt: null,
        completedLateDays: 0,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: 'task_demo_4',
        title: '找导师要推荐信模板',
        note: '',
        quadrant: 2,
        estimateMinutes: 0,
        date: dayKey(earlier),
        originDate: dayKey(earlier),
        done: false,
        doneAt: null,
        completedLateDays: 0,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: 'task_demo_5',
        title: '交掉的那份周报',
        note: '',
        quadrant: 3,
        estimateMinutes: 0,
        date: today,
        originDate: today,
        done: true,
        doneAt: now.toISOString(),
        completedLateDays: 0,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    ],
    habits: [
      {
        id: 'habit_demo_1',
        title: '背单词 30 新 30 旧',
        time: '20:00',
        note: '',
        createdAt: today,
        checkins: { [today]: now.toISOString() },
      },
      {
        id: 'habit_demo_2',
        title: '跑步 3 公里',
        time: '07:30',
        note: '',
        createdAt: today,
        checkins: {},
      },
      {
        id: 'habit_demo_3',
        title: '睡前不看手机',
        time: '22:30',
        note: '',
        createdAt: today,
        checkins: { [today]: now.toISOString() },
      },
    ],
    meta: { demo: true },
  };
}

function main() {
  const electronPath = findElectron();
  if (!electronPath) {
    console.error('找不到 electron.exe。先 npm install，或设置环境变量 FUGUANG_ELECTRON_PATH。');
    process.exit(1);
  }

  fs.rmSync(CAPTURE_DATA, { recursive: true, force: true });
  fs.mkdirSync(CAPTURE_DATA, { recursive: true });
  fs.rmSync(CAPTURE_TODO, { recursive: true, force: true });
  fs.mkdirSync(CAPTURE_TODO, { recursive: true });
  fs.writeFileSync(path.join(CAPTURE_TODO, 'data.json'), JSON.stringify(demoData(), null, 2), 'utf8');

  const env = {
    ...process.env,
    FUGUANG_SCREENSAVER_CAPTURE: '1',
    FUGUANG_SCREENSAVER_DEMO: '1',
    FUGUANG_SCREENSAVER_DATA_DIR: CAPTURE_DATA,
    FUGUANG_TODO_DATA_DIR: CAPTURE_TODO,
  };
  delete env.ELECTRON_RUN_AS_NODE;

  const child = spawn(electronPath, [ROOT, '--capture'], {
    cwd: ROOT,
    env,
    stdio: 'inherit',
    windowsHide: false,
  });

  child.on('error', (error) => {
    console.error('could not start Electron:', error.message);
    process.exit(1);
  });

  child.on('exit', (code) => {
    process.exit(code == null ? 0 : code);
  });
}

main();
