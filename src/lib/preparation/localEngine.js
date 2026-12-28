import { EXAMS, SUBJECTS } from '../../config/taxonomy';
import { dateRange, recurrenceMatches, validateRecurrence, validDate, PROGRESS_STATES } from './calendar';

// Fictional development data only. Production always uses the database RPCs.
const fixtureTopic = { id: 'dev-topic-two-port', subjectId: 'network-theory',
  title: 'Two-port networks (development example)', provenance: 'development' };
const fixtureSyllabuses = ['rrb-je', 'ssc-je', 'gate'].map(examId => ({
  id: 'dev-syllabus-' + examId, examId, subjectId: 'network-theory', reviewStatus: 'development',
}));
const fixtureItems = fixtureSyllabuses.map(s => ({
  id: 'dev-item-' + s.examId, syllabusId: s.id, topicId: fixtureTopic.id,
  requiredDepth: 'Development example', sortOrder: 0,
}));

function state(db) {
  return db.preparationFoundation ??= { topics: [], topicProgress: [], itemProgress: [],
    roadmaps: [], roadmapItems: [], rules: [], revisions: [], events: [] };
}

export function localWorkspace(db, uid, first, last) {
  dateRange(first, last);
  const p = state(db);
  const own = row => row.userId === uid;
  const roadmaps = p.roadmaps.filter(own);
  const rules = p.rules.filter(own);
  return {
    topics: [fixtureTopic, ...p.topics.filter(r => r.ownerId === uid)],
    syllabuses: fixtureSyllabuses, items: fixtureItems,
    topicProgress: p.topicProgress.filter(own), itemProgress: p.itemProgress.filter(own),
    roadmaps, roadmapItems: p.roadmapItems.filter(i => roadmaps.some(r => r.id === i.roadmapId)),
    rules, revisions: p.revisions.filter(v => rules.some(r => r.id === v.ruleId)),
    tasks: db.tasks.filter(t => own(t) && [t.taskDate, t.nominalDate].some(d => d && d >= first && d <= last)),
    targets: db.targets.filter(own),
    events: p.events.filter(e => own(e) && [e.oldDate, e.newDate].some(d => d && d >= first && d <= last)),
    exams: EXAMS.map(e => ({ ...e, id: e.slug })),
    subjects: SUBJECTS.map(s => ({ ...s, id: s.slug })),
    examSubjects: EXAMS.flatMap(e => (e.subjectSlugs || []).map(subjectId => ({ examId: e.slug, subjectId }))),
  };
}

export function localChange(db, uid, action, input, makeId = () => crypto.randomUUID()) {
  if (!db.users.some(u => u.id === uid && (!u.accountStatus || u.accountStatus === 'active'))) {
    throw new Error('Account access unavailable.');
  }
  const p = state(db);
  const own = row => row.userId === uid;
  const topic = id => [fixtureTopic, ...p.topics.filter(t => t.ownerId === uid)].find(t => t.id === id);
  const item = id => fixtureItems.find(i => i.id === id);
  const title = String(input.title || '').trim();
  const requireTitle = () => { if (!title || title.length > 200) throw new Error('Enter a title of at most 200 characters.'); };
  const refs = () => {
    const exam = EXAMS.find(e => e.slug === input.examId);
    if (!exam?.subjectSlugs?.includes(input.subjectId)) throw new Error('Choose a subject in the selected exam.');
    if (input.topicId && topic(input.topicId)?.subjectId !== input.subjectId) throw new Error('Topic unavailable.');
    if (input.syllabusItemId) {
      const i = item(input.syllabusItemId);
      const s = fixtureSyllabuses.find(v => v.id === i?.syllabusId);
      if (!i || s.examId !== input.examId || s.subjectId !== input.subjectId || (input.topicId && i.topicId !== input.topicId)) {
        throw new Error('Syllabus item unavailable.');
      }
    }
    if (input.roadmapItemId && !p.roadmapItems.some(i => {
      const roadmap = p.roadmaps.find(r => r.id === i.roadmapId && own(r));
      const requirement = item(i.syllabusItemId);
      const syllabus = fixtureSyllabuses.find(s => s.id === requirement?.syllabusId);
      const target = db.targets.find(t => t.id === i.targetId && own(t));
      return i.id === input.roadmapItemId && roadmap && (!roadmap.examId || roadmap.examId === input.examId)
        && (!i.topicId || topic(i.topicId)?.subjectId === input.subjectId)
        && (!i.syllabusItemId || (syllabus?.examId === input.examId && syllabus?.subjectId === input.subjectId))
        && (!i.targetId || (target?.examSlug === input.examId && (!target.subjectSlug || target.subjectSlug === input.subjectId)));
    })) throw new Error('Roadmap item unavailable.');
    if (input.targetId && !db.targets.some(t => t.id === input.targetId && own(t)
      && t.examSlug === input.examId && (!t.subjectSlug || t.subjectSlug === input.subjectId))) throw new Error('Target unavailable.');
  };
  if (action === 'topic_create') {
    requireTitle();
    if (!SUBJECTS.some(s => s.slug === input.subjectId) || (input.parentId && topic(input.parentId)?.subjectId !== input.subjectId)) {
      throw new Error('Subject or parent unavailable.');
    }
    const existing = p.topics.find(t => t.ownerId === uid && t.subjectId === input.subjectId && t.title.toLowerCase() === title.toLowerCase());
    if (existing) return { id: existing.id };
    const id = makeId();
    p.topics.push({ id, ownerId: uid, subjectId: input.subjectId, parentId: input.parentId || null, title, provenance: 'user_defined' });
    return { id };
  }
  if (['topic_progress', 'item_progress'].includes(action)) {
    if (!PROGRESS_STATES.includes(input.state)) throw new Error('Invalid progress state.');
    const isTopic = action === 'topic_progress';
    const key = isTopic ? 'topicId' : 'syllabusItemId';
    if (!(isTopic ? topic(input[key]) : item(input[key]))) throw new Error('Progress item unavailable.');
    const list = isTopic ? p.topicProgress : p.itemProgress;
    const existing = list.find(r => own(r) && r[key] === input[key]);
    if (existing) { existing.state = input.state; existing.version++; existing.updatedAt = new Date().toISOString(); }
    else list.push({ userId: uid, [key]: input[key], state: input.state, version: 1, updatedAt: new Date().toISOString() });
    return { id: input[key] };
  }
  if (action === 'target_create') {
    requireTitle();
    if (!input.requestKey || !validDate(input.date) || !EXAMS.some(e => e.slug === input.examId
      && (!input.subjectId || e.subjectSlugs.includes(input.subjectId)))
      || !['syllabus','revision','pyq','exam_date','milestone'].includes(input.targetType)) throw new Error('Invalid target.');
    const existing = db.targets.find(t => own(t) && t.requestKey === input.requestKey);
    if (existing) return { id: existing.id };
    const id = makeId();
    db.targets.push({ id, userId: uid, title, examSlug: input.examId, subjectSlug: input.subjectId || '',
      targetDate: input.date, targetType: input.targetType, status: 'active', requestKey: input.requestKey });
    return { id };
  }
  if (action === 'roadmap_create') {
    requireTitle();
    if (!input.requestKey || !validDate(input.startDate) || (input.deadline && (!validDate(input.deadline) || input.deadline < input.startDate))
      || (input.examId && !EXAMS.some(e => e.slug === input.examId))) throw new Error('Check roadmap dates and exam.');
    const existing = p.roadmaps.find(r => own(r) && r.requestKey === input.requestKey);
    if (existing) return { id: existing.id };
    const id = makeId();
    p.roadmaps.push({ id, userId: uid, title, examId: input.examId || null, startDate: input.startDate,
      deadline: input.deadline || null, status: 'active', requestKey: input.requestKey });
    return { id };
  }
  if (action === 'roadmap_item') {
    const roadmap = p.roadmaps.find(r => r.id === input.roadmapId && own(r));
    if (!input.requestKey || !roadmap || (!input.topicId && !input.syllabusItemId && !input.targetId)
      || (input.topicId && !topic(input.topicId)) || (input.syllabusItemId && !item(input.syllabusItemId))
      || (input.targetId && !db.targets.some(t => t.id === input.targetId && own(t) && (!t.roadmapId || t.roadmapId === roadmap.id)))) {
      throw new Error('Roadmap item unavailable.');
    }
    if ((roadmap.examId && input.syllabusItemId && fixtureSyllabuses.find(s => s.id === item(input.syllabusItemId)?.syllabusId)?.examId !== roadmap.examId)
      || (roadmap.examId && input.targetId && db.targets.find(t => t.id === input.targetId)?.examSlug !== roadmap.examId)
      || (input.topicId && input.syllabusItemId && item(input.syllabusItemId)?.topicId !== input.topicId)) {
      throw new Error('Roadmap scope mismatch.');
    }
    const existing = p.roadmapItems.find(i => i.roadmapId === roadmap.id && i.requestKey === input.requestKey);
    if (existing) return { id: existing.id };
    const id = makeId();
    p.roadmapItems.push({ id, roadmapId: roadmap.id, topicId: input.topicId || null,
      syllabusItemId: input.syllabusItemId || null, targetId: input.targetId || null, sortOrder: input.sortOrder || 0, requestKey: input.requestKey });
    if (input.targetId) db.targets.find(t => t.id === input.targetId).roadmapId = roadmap.id;
    return { id };
  }
  if (action === 'task_create' || action === 'rule_create') {
    requireTitle(); refs();
    const minutes = Number(input.plannedMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new Error('Invalid planned duration.');
    if (action === 'task_create') {
      if (!input.requestKey || !validDate(input.date)) throw new Error('Date and request key required.');
      const existing = db.tasks.find(t => own(t) && t.requestKey === input.requestKey);
      if (existing) return { id: existing.id };
      const id = makeId();
      db.tasks.push({ id, userId: uid, title, examSlug: input.examId, subjectSlug: input.subjectId,
        notes: input.notes || '', plannedMinutes: minutes, recordedMinutes: 0, status: 'pending',
        taskDate: input.date, isPublic: false, scheduleState: 'active', scheduleVersion: 1,
        topicId: input.topicId || null, syllabusItemId: input.syllabusItemId || null,
        roadmapItemId: input.roadmapItemId || null, targetId: input.targetId || null, requestKey: input.requestKey });
      return { id };
    }
    validateRecurrence(input.recurrence);
    if (!input.requestKey) throw new Error('Request key required.');
    const existing = p.rules.find(r => own(r) && r.requestKey === input.requestKey);
    if (existing) return { id: existing.id };
    const id = makeId();
    p.rules.push({ id, userId: uid, title, examId: input.examId, subjectId: input.subjectId,
      topicId: input.topicId || null, syllabusItemId: input.syllabusItemId || null,
      roadmapItemId: input.roadmapItemId || null, targetId: input.targetId || null, requestKey: input.requestKey });
    p.revisions.push({ id: makeId(), ruleId: id, effectiveDate: input.recurrence.startDate,
      recurrence: structuredClone(input.recurrence), plannedMinutes: minutes, localTime: input.localTime || null });
    return { id };
  }
  if (action === 'rule_revise') {
    if (!p.rules.some(r => r.id === input.ruleId && own(r))) throw new Error('Rule unavailable.');
    validateRecurrence(input.recurrence);
    if (!validDate(input.effectiveDate) || input.recurrence.startDate < input.effectiveDate
      || p.revisions.some(r => r.ruleId === input.ruleId && r.effectiveDate === input.effectiveDate)) throw new Error('Invalid revision.');
    const id = makeId();
    p.revisions.push({ id, ruleId: input.ruleId, effectiveDate: input.effectiveDate,
      recurrence: structuredClone(input.recurrence), plannedMinutes: input.plannedMinutes, localTime: input.localTime || null });
    return { id };
  }
  if (action === 'schedule_generate') {
    const rule = p.rules.find(r => r.id === input.ruleId && own(r));
    if (!rule) throw new Error('Rule unavailable.');
    let created = 0;
    for (const date of dateRange(input.startDate, input.endDate)) {
      const rev = p.revisions.filter(v => v.ruleId === rule.id && v.effectiveDate <= date)
        .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];
      if (!rev || !recurrenceMatches(rev.recurrence, date)
        || db.tasks.some(t => t.timetableRuleId === rule.id && t.nominalDate === date)) continue;
      const id = makeId();
      db.tasks.push({ id, userId: uid, title: rule.title, examSlug: rule.examId, subjectSlug: rule.subjectId,
        topicId: rule.topicId, syllabusItemId: rule.syllabusItemId, roadmapItemId: rule.roadmapItemId,
        targetId: rule.targetId, timetableRuleId: rule.id, ruleRevisionId: rev.id, nominalDate: date,
        taskDate: date, plannedMinutes: rev.plannedMinutes, plannedTime: rev.localTime, recordedMinutes: 0, notes: '',
        status: 'pending', isPublic: false, scheduleState: 'active', scheduleVersion: 1 });
      p.events.push({ id: makeId(), taskId: id, userId: uid, kind: 'materialized', newDate: date });
      created++;
    }
    return { created };
  }
  if (action === 'task_move' || action === 'task_cancel') {
    const prior = p.events.find(e => own(e) && e.requestKey === input.requestKey && input.requestKey);
    if (prior) return { id: prior.taskId };
    const task = db.tasks.find(t => t.id === input.taskId && own(t));
    if (!input.requestKey || !task || task.status === 'completed' || task.scheduleState === 'cancelled'
      || (task.scheduleVersion || 1) !== input.version) throw new Error('Task unavailable or changed. Reload the calendar.');
    if (action === 'task_move' && !validDate(input.date)) throw new Error('Invalid date.');
    const oldDate = task.taskDate;
    if (action === 'task_move') task.taskDate = input.date;
    else task.scheduleState = 'cancelled';
    task.isPublic = false;
    task.scheduleVersion = (task.scheduleVersion || 1) + 1;
    p.events.push({ id: makeId(), taskId: task.id, userId: uid, kind: action === 'task_move' ? 'moved' : 'cancelled',
      oldDate, newDate: action === 'task_move' ? input.date : null, requestKey: input.requestKey });
    return { id: task.id };
  }
  throw new Error('Unknown preparation action.');
}
