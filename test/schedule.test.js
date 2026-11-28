'use strict';

const test = require('node:test');
const assert = require('node:assert');

const S = require('../src/schedule');

const NOW = new Date(2026, 10, 28, 9, 41, 0); // 2026-11-28 09:41 local

function fixture() {
  return {
    appointments: [
      { id: 'a1', title: '早起复盘', date: '2026-11-28', time: '08:30', done: true, quadrant: 2 },
      { id: 'a2', title: '小组汇报', date: '2026-11-28', time: '09:30', location: '学校', quadrant: 1 },
      { id: 'a3', title: '整理选题资料', date: '2026-11-28', time: '14:00', quadrant: 2 },
      { id: 'a4', title: '背单词', date: '2026-11-28', time: '20:00', quadrant: 3 },
      { id: 'a5', title: '明天的会', date: '2026-11-29', time: '10:00', quadrant: 1 },
      { id: 'a6', title: '待定事项', date: '2026-11-28', time: '', quadrant: 4 },
    ],
    tasks: [
      { id: 't1', title: '读论文', date: '2026-11-28', quadrant: 1, done: false },
      { id: 't2', title: '昨天没做完的', date: '2026-11-27', quadrant: 3, done: false },
      { id: 't3', title: '已经做完的', date: '2026-11-28', quadrant: 2, done: true },
      { id: 't4', title: '后天的事', date: '2026-11-30', quadrant: 2, done: false },
    ],
    habits: [
      { id: 'h1', title: '背单词', time: '07:00', checkins: {} },
      { id: 'h2', title: '跑步', time: '20:00', checkins: { '2026-11-28': '2026-11-28T12:00:00.000Z' } },
    ],
  };
}

test('date helpers use the local calendar', () => {
  assert.equal(S.todayKey(NOW), '2026-11-28');
  assert.equal(S.monthDay(NOW), '2026年11月28日');
  assert.equal(S.weekday(NOW), '星期六');
  assert.equal(S.minutesOf('09:30'), 570);
  assert.equal(S.minutesOf('9:05'), 545);
  assert.equal(S.minutesOf('24:00'), null);
  assert.equal(S.minutesOf(''), null);
  assert.equal(S.minutesOf(undefined), null);
});

test('daysBetween counts calendar days', () => {
  assert.equal(S.daysBetween('2026-11-27', '2026-11-28'), 1);
  assert.equal(S.daysBetween('2026-11-28', '2026-11-28'), 0);
  assert.equal(S.daysBetween('2026-11-30', '2026-11-28'), -2);
  assert.equal(S.daysBetween('nope', '2026-11-28'), 0);
});

test('buildSchedule keeps only today and marks now/next', () => {
  const schedule = S.buildSchedule(fixture(), NOW);
  assert.equal(schedule.date, '2026-11-28');
  assert.equal(schedule.weekday, '星期六');
  assert.equal(schedule.loaded, true);

  const titles = schedule.appointments.map((item) => item.title);
  assert.deepEqual(titles, ['早起复盘', '小组汇报', '整理选题资料', '背单词', '待定事项']);

  const byId = Object.fromEntries(schedule.appointments.map((item) => [item.id, item]));
  assert.equal(byId.a1.status, 'done');
  assert.equal(byId.a2.status, 'now');
  assert.equal(byId.a3.status, 'next');
  assert.equal(byId.a4.status, 'upcoming');
  assert.equal(byId.a6.status, 'upcoming');
  assert.equal(byId.a2.time, '09:30');
  assert.equal(byId.a2.countdown, '已开始 11 分钟');
  assert.equal(byId.a3.countdown, '还有 259 分钟');

  assert.equal(schedule.current.id, 'a2');
  assert.equal(schedule.next.id, 'a3');
  assert.equal(schedule.counts.appointmentsAll, 5);
  assert.equal(schedule.counts.appointments, 4);
});

test('buildSchedule keeps today plus carried-over tasks', () => {
  const schedule = S.buildSchedule(fixture(), NOW);
  const titles = schedule.tasks.map((item) => item.title);
  assert.deepEqual(titles, ['昨天没做完的', '读论文']);
  assert.equal(schedule.tasks[0].carriedDays, 1);
  assert.equal(schedule.tasks[0].today, false);
  assert.equal(schedule.tasks[1].carriedDays, 0);
  assert.equal(schedule.counts.tasks, 2);
  assert.equal(schedule.counts.tasksDone, 1);
});

test('buildSchedule reads habit check-ins for today', () => {
  const schedule = S.buildSchedule(fixture(), NOW);
  assert.equal(schedule.habits.length, 2);
  assert.equal(schedule.habits[0].title, '背单词');
  assert.equal(schedule.habits[0].done, false);
  assert.equal(schedule.habits[1].title, '跑步');
  assert.equal(schedule.habits[1].done, true);
  assert.equal(schedule.counts.habits, 2);
  assert.equal(schedule.counts.habitsDone, 1);
});

test('an afternoon run marks the morning appointments as past', () => {
  const afternoon = new Date(2026, 10, 28, 16, 10, 0);
  const schedule = S.buildSchedule(fixture(), afternoon);
  const byId = Object.fromEntries(schedule.appointments.map((item) => [item.id, item]));
  assert.equal(byId.a2.status, 'past');
  assert.equal(byId.a3.status, 'past');
  assert.equal(byId.a4.status, 'next');
  assert.equal(schedule.next.id, 'a4');
});

test('missing or broken data yields an empty, loaded=false schedule', () => {
  const schedule = S.buildSchedule(null, NOW);
  assert.equal(schedule.loaded, false);
  assert.equal(schedule.empty, true);
  assert.equal(schedule.appointments.length, 0);
  assert.equal(schedule.tasks.length, 0);
  assert.equal(schedule.habits.length, 0);
  assert.equal(schedule.counts.appointments, 0);
  assert.equal(S.signText(schedule), '');
});

test('signText describes what the mascot should announce', () => {
  const schedule = S.buildSchedule(fixture(), NOW);
  assert.match(S.signText(schedule), /^现在 09:30 小组汇报$/);
  const later = S.buildSchedule(fixture(), new Date(2026, 10, 28, 12, 0, 0));
  assert.match(S.signText(later), /^下一项 14:00 整理选题资料$/);
});
