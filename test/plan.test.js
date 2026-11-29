'use strict';

const test = require('node:test');
const assert = require('node:assert');

const P = require('../src/plan');

function scheduleWith(overrides = {}) {
  return {
    appointments: overrides.appointments || [],
    tasks: overrides.tasks || [],
  };
}

const MORNING = new Date(2026, 10, 29, 9, 0, 0);

test('clock helpers round-trip', () => {
  assert.equal(P.clock(0), '00:00');
  assert.equal(P.clock(9 * 60 + 5), '09:05');
  assert.equal(P.clock(22 * 60), '22:00');
  assert.equal(P.parseClock('09:05'), 545);
  assert.equal(P.parseClock('22:00'), 1320);
  assert.equal(P.parseClock('9:05'), 545);
  assert.equal(P.parseClock('25:00'), null);
  assert.equal(P.parseClock('oops'), null);
});

test('tasks are ranked by quadrant, then carried days, then size', () => {
  const schedule = scheduleWith({
    appointments: [{ id: 'a1', title: '小组汇报', minutes: 14 * 60, time: '14:00', quadrant: 1, done: false }],
    tasks: [
      { id: 't1', title: '读论文', quadrant: 1, estimateMinutes: 60, carriedDays: 0 },
      { id: 't2', title: '发邮件', quadrant: 2, estimateMinutes: 30, carriedDays: 0 },
      { id: 't3', title: '整理数据', quadrant: 2, estimateMinutes: 45, carriedDays: 2 },
      { id: 't4', title: '大扫除', quadrant: 3, estimateMinutes: 200, carriedDays: 0 },
      { id: 't5', title: '看视频', quadrant: 4, estimateMinutes: 0, carriedDays: 0 },
    ],
  });
  const plan = P.buildPlan(schedule, MORNING, {});

  assert.equal(plan.items[0].kind, 'task');
  const appointment = plan.items.find((item) => item.kind === 'appointment');
  assert.equal(appointment.start, 14 * 60);
  assert.equal(appointment.end, 14 * 60 + 45);
  assert.equal(appointment.status, 'later');

  const taskOrder = plan.items.filter((item) => item.kind === 'task').map((item) => item.title);
  assert.deepEqual(taskOrder, ['读论文', '整理数据', '发邮件', '大扫除', '看视频']);
  assert.equal(plan.stats.taskCount, 5);
  assert.equal(plan.stats.unscheduledCount, 0);
  assert.equal(plan.stats.firstTask.title, '读论文');
  assert.ok(plan.stats.breaks >= 1, 'a break is inserted after a long focus run');
  assert.deepEqual(
    plan.items.filter((item) => item.kind === 'task').map((item) => item.order),
    [1, 2, 3, 4, 5],
  );
});

test('appointments keep a 10 minute walk-in buffer and split the day', () => {
  const schedule = scheduleWith({
    appointments: [{ id: 'a1', title: '讨论', minutes: 14 * 60, time: '14:00', quadrant: 1, done: false }],
    tasks: [{ id: 't1', title: '写报告', quadrant: 1, estimateMinutes: 120, carriedDays: 0 }],
  });
  const plan = P.buildPlan(schedule, MORNING, {});
  const task = plan.items.find((item) => item.kind === 'task');
  assert.equal(task.start, 9 * 60);
  assert.equal(task.end, 11 * 60);

  const appointment = plan.items.find((item) => item.kind === 'appointment');
  assert.equal(appointment.start, 14 * 60);
  assert.equal(appointment.end, 14 * 60 + 45);

  // nothing gets planned inside the buffer window
  for (const item of plan.items) {
    if (item.kind === 'task') {
      assert.ok(item.end <= 14 * 60 - 10, 'task never runs into the walk-in buffer');
    }
  }
});

test('a task that cannot fit anywhere is reported, not squeezed in', () => {
  const late = new Date(2026, 10, 29, 21, 0, 0);
  const schedule = scheduleWith({
    tasks: [{ id: 't1', title: '跑数据', quadrant: 1, estimateMinutes: 150, carriedDays: 0 }],
  });
  const plan = P.buildPlan(schedule, late, { workdayEnd: '22:00' });
  assert.equal(plan.items.length, 0);
  assert.equal(plan.stats.unscheduledCount, 1);
  assert.equal(plan.unscheduled[0].title, '跑数据');
});

test('an unfinished morning appointment is marked past, and the plan starts after it', () => {
  const afternoon = new Date(2026, 10, 29, 15, 0, 0);
  const schedule = scheduleWith({
    appointments: [{ id: 'a1', title: '早会', minutes: 9 * 60, time: '09:00', quadrant: 1, done: false }],
    tasks: [{ id: 't1', title: '写报告', quadrant: 2, estimateMinutes: 30, carriedDays: 0 }],
  });
  const plan = P.buildPlan(schedule, afternoon, {});
  const appointment = plan.items.find((item) => item.kind === 'appointment');
  assert.equal(appointment.status, 'past');
  const task = plan.items.find((item) => item.kind === 'task');
  assert.equal(task.start, 15 * 60);
  assert.equal(task.status, 'now');
  assert.equal(plan.next.title, '写报告');
});

test('default duration and the 120 minute cap apply', () => {
  assert.equal(P.taskMinutes({ estimateMinutes: 0 }, P.DEFAULT_OPTIONS), 30);
  assert.equal(P.taskMinutes({ estimateMinutes: 200 }, P.DEFAULT_OPTIONS), 120);
  assert.equal(P.taskMinutes({ estimateMinutes: 5 }, P.DEFAULT_OPTIONS), 15);
  assert.equal(P.taskMinutes({ estimateMinutes: 42 }, P.DEFAULT_OPTIONS), 40);
});

test('empty schedule produces an empty plan', () => {
  const plan = P.buildPlan(scheduleWith(), MORNING, {});
  assert.equal(plan.empty, true);
  assert.equal(plan.items.length, 0);
  assert.equal(plan.stats.totalTaskCount, 0);
  assert.equal(plan.next, null);
  assert.equal(plan.workdayEnd, '22:00');
});

test('workday end is respected', () => {
  const schedule = scheduleWith({
    tasks: [
      { id: 't1', title: 'A', quadrant: 1, estimateMinutes: 60 },
      { id: 't2', title: 'B', quadrant: 2, estimateMinutes: 60 },
    ],
  });
  const plan = P.buildPlan(schedule, new Date(2026, 10, 29, 20, 30, 0), { workdayEnd: '22:00' });
  for (const item of plan.items) {
    assert.ok(item.end <= 22 * 60, `${item.title} ends before workday end`);
  }
  assert.equal(plan.stats.taskCount, 1);
  assert.equal(plan.stats.unscheduledCount, 1);
});
