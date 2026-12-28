import { describe, expect, it } from 'vitest';
import { addDays, monthRange, weekday, validDate, dateRange, recurrenceMatches, validateRecurrence, coverage } from '../lib/preparation/calendar';
import { localChange, localWorkspace } from '../lib/preparation/localEngine';

function fixture() {
  return { users: [{ id: 'a', accountStatus: 'active' }, { id: 'b', accountStatus: 'active' }],
    tasks: [{ id: 'old', userId: 'a', title: 'Legacy', taskDate: '2026-01-01', recordedMinutes: 45,
      status: 'completed' }], targets: [{ id: 'goal', userId: 'a', examSlug: 'rrb-je', targetType: 'milestone' }] };
}
function changes() {
  const db = fixture();
  let id = 0;
  const change = (action, payload, user = 'a') => localChange(db, user, action, payload, () => 'id-' + ++id);
  return { db, change };
}
const rule = { kind: 'weekly', startDate: '2026-01-05', endDate: '2026-01-31', interval: 2, weekdays: [1, 3] };

describe('calendar and recurrence', () => {
  it('handles month and year boundaries without local machine timezone arithmetic', () => {
    expect(monthRange('2026-12-31')).toEqual({ first: '2026-12-01', last: '2026-12-31',
      next: '2027-01-01', previous: '2026-11-01' });
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(weekday('2026-01-05')).toBe(1);
    expect(validDate('2026-02-31')).toBe(false);
    expect(() => dateRange('2026-01-01', '2026-12-31')).toThrow();
  });
  it('supports once, daily, weekly and explicit custom dates with inclusive bounds', () => {
    expect(recurrenceMatches({ kind: 'once', startDate: '2026-01-05' }, '2026-01-05')).toBe(true);
    expect(recurrenceMatches({ kind: 'daily', startDate: '2026-01-05', interval: 2 }, '2026-01-06')).toBe(false);
    expect(recurrenceMatches(rule, '2026-01-07')).toBe(true);
    expect(recurrenceMatches(rule, '2026-01-12')).toBe(false);
    expect(recurrenceMatches(rule, '2026-01-19')).toBe(true);
    expect(recurrenceMatches(rule, '2026-02-02')).toBe(false);
    expect(recurrenceMatches({ kind: 'custom', startDate: '2026-01-01', dates: ['2026-01-09'] }, '2026-01-09')).toBe(true);
    expect(() => validateRecurrence({ ...rule, weekdays: [] })).toThrow();
    expect(() => validateRecurrence({ ...rule, interval: 0 })).toThrow();
  });
  it('counts separate unweighted coverage on leaves', () => {
    const items = [{ id: 'p' }, { id: 'a', parentId: 'p' }, { id: 'b', parentId: 'p' }, { id: 'c' }];
    expect(coverage(items, [{ syllabusItemId: 'p', state: 'revised' }, { syllabusItemId: 'a', state: 'studied' },
      { syllabusItemId: 'b', state: 'practiced' }, { syllabusItemId: 'c', state: 'revised' }]))
      .toEqual({ total: 3, studied: 3, practiced: 2, revised: 1 });
    expect(coverage([], [])).toEqual({ total: 0, studied: 0, practiced: 0, revised: 0 });
  });
});

describe('shared preparation records', () => {
  it('keeps legacy tasks and minutes intact and isolates workspace reads', () => {
    const { db } = changes();
    expect(localWorkspace(db, 'a', '2026-01-01', '2026-01-31').tasks[0].recordedMinutes).toBe(45);
    expect(localWorkspace(db, 'b', '2026-01-01', '2026-01-31').tasks).toEqual([]);
    expect(localWorkspace(db, 'b', '2026-01-01', '2026-01-31').targets).toEqual([]);
  });
  it('keeps private topics and progress scoped and does not infer mastery from tasks', () => {
    const { db, change } = changes();
    const { id } = change('topic_create', { subjectId: 'network-theory', title: 'Private topic' });
    change('topic_progress', { topicId: id, state: 'studied' });
    expect(localWorkspace(db, 'b', '2026-01-01', '2026-01-31').topics.some(t => t.id === id)).toBe(false);
    expect(() => change('topic_progress', { topicId: id, state: 'revised' }, 'b')).toThrow();
    expect(localWorkspace(db, 'a', '2026-01-01', '2026-01-31').itemProgress).toEqual([]);
    expect(db.tasks[0].status).toBe('completed');
  });
  it('reuses foundation across exam mappings but keeps exam depth separate', () => {
    const { db, change } = changes();
    change('topic_progress', { topicId: 'dev-topic-two-port', state: 'studied' });
    change('item_progress', { syllabusItemId: 'dev-item-rrb-je', state: 'practiced' });
    const ws = localWorkspace(db, 'a', '2026-01-01', '2026-01-31');
    expect(ws.topicProgress).toHaveLength(1);
    expect(ws.itemProgress.map(p => p.syllabusItemId)).toEqual(['dev-item-rrb-je']);
    expect(ws.items.filter(i => i.topicId === 'dev-topic-two-port')).toHaveLength(3);
  });
  it('links a private roadmap and milestone without duplicating the target', () => {
    const { db, change } = changes();
    const plan = { title: 'Plan', examId: 'rrb-je', startDate: '2026-01-01', deadline: '2026-03-01', requestKey: 'plan' };
    const roadmap = change('roadmap_create', plan);
    expect(change('roadmap_create', plan)).toEqual(roadmap);
    const link = { roadmapId: roadmap.id, targetId: 'goal', requestKey: 'link' };
    expect(change('roadmap_item', link)).toEqual(change('roadmap_item', link));
    expect(db.targets).toHaveLength(1);
    expect(db.targets[0].roadmapId).toBe(roadmap.id);
    expect(() => change('roadmap_item', link, 'b')).toThrow();
  });
  it('rejects incompatible subject and cross-owner task links', () => {
    const { change } = changes();
    expect(() => change('task_create', { title: 'X', examId: 'rrb-je', subjectId: 'indian-polity',
      date: '2026-01-01', plannedMinutes: 30, requestKey: 'r' })).toThrow();
    expect(() => change('task_create', { title: 'X', examId: 'rrb-je', subjectId: 'network-theory',
      date: '2026-01-01', plannedMinutes: 30, requestKey: 'r', targetId: 'goal' }, 'b')).toThrow();
  });
  it('generates once, preserves moved and cancelled identities, and never moves completed work', () => {
    const { db, change } = changes();
    const { id } = change('rule_create', { title: 'Practice', examId: 'rrb-je', subjectId: 'network-theory',
      plannedMinutes: 30, recurrence: rule, requestKey: 'weekly', localTime: '09:30' });
    expect(change('rule_create', { title: 'Practice', examId: 'rrb-je', subjectId: 'network-theory',
      plannedMinutes: 30, recurrence: rule, requestKey: 'weekly', localTime: '09:30' })).toEqual({ id });
    expect(change('schedule_generate', { ruleId: id, startDate: '2026-01-05', endDate: '2026-01-07' }).created).toBe(2);
    const first = db.tasks.find(t => t.nominalDate === '2026-01-05');
    expect(first.plannedTime).toBe('09:30');
    change('task_move', { taskId: first.id, date: '2026-02-01', version: 1, requestKey: 'move' });
    expect(change('schedule_generate', { ruleId: id, startDate: '2026-01-05', endDate: '2026-01-07' }).created).toBe(0);
    expect(localWorkspace(db, 'a', '2026-01-01', '2026-01-31').tasks.some(t => t.id === first.id)).toBe(true);
    expect(db.preparationFoundation.events.some(e => e.oldDate === '2026-01-05' && e.newDate === '2026-02-01')).toBe(true);
    const second = db.tasks.find(t => t.nominalDate === '2026-01-07');
    second.status = 'completed';
    expect(() => change('task_move', { taskId: second.id, date: '2026-01-08', version: 1, requestKey: 'no' })).toThrow();
    change('task_cancel', { taskId: first.id, version: 2, requestKey: 'cancel' });
    expect(change('schedule_generate', { ruleId: id, startDate: '2026-01-05', endDate: '2026-01-07' }).created).toBe(0);
    expect(db.tasks[0].recordedMinutes).toBe(45);
  });
  it('applies revisions only to unmaterialized dates', () => {
    const { db, change } = changes();
    const { id } = change('rule_create', { title: 'Daily', examId: 'rrb-je', subjectId: 'network-theory',
      plannedMinutes: 30, requestKey: 'daily', recurrence: { kind: 'daily', startDate: '2026-01-01' } });
    change('schedule_generate', { ruleId: id, startDate: '2026-01-01', endDate: '2026-01-02' });
    change('rule_revise', { ruleId: id, effectiveDate: '2026-01-02', plannedMinutes: 60,
      recurrence: { kind: 'daily', startDate: '2026-01-02' } });
    change('schedule_generate', { ruleId: id, startDate: '2026-01-02', endDate: '2026-01-03' });
    expect(db.tasks.find(t => t.nominalDate === '2026-01-02').plannedMinutes).toBe(30);
    expect(db.tasks.find(t => t.nominalDate === '2026-01-03').plannedMinutes).toBe(60);
  });
  it('revokes legacy sharing when a task is moved or cancelled', () => {
    const { db, change } = changes();
    db.tasks.push({ id: 'shared', userId: 'a', title: 'Shared', taskDate: '2026-01-01',
      status: 'pending', isPublic: true, recordedMinutes: 15 });
    change('task_move', { taskId: 'shared', date: '2026-01-02', version: 1, requestKey: 'move-shared' });
    expect(db.tasks.find(t => t.id === 'shared')).toMatchObject({
      taskDate: '2026-01-02', isPublic: false, recordedMinutes: 15,
    });
  });
});
