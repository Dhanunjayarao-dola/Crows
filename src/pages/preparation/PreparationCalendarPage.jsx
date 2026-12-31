import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, Card, Input, Select, Textarea, Alert, Badge } from '../../components/ui/Primitives';
import { changePreparationWorkspace, getPreparationWorkspace, updatePreparationTask } from '../../lib/dataAdapter';
import { useStudyDate } from '../../lib/studyDate';
import { addDays, monthRange, weekday, recurrenceMatches, PROGRESS_STATES, coverage } from '../../lib/preparation/calendar';
import { StudyDayDiary } from './StudyDayDiary';
import { useStudyTimer } from '../../context/StudyTimerContext';
import { LearningConnections } from '../learning/HourlyPages';
import { AcademyDay } from '../academies/AcademyEcosystem';

const labelState = value => value.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
const key = () => crypto.randomUUID();
const empty = { exams: [], subjects: [], examSubjects: [], topics: [], syllabuses: [], items: [],
  topicProgress: [], itemProgress: [], roadmaps: [], roadmapItems: [], rules: [], revisions: [],
  tasks: [], targets: [], events: [] };
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const options = rows => rows.map(r => ({ value: r.id, label: r.name || r.title }));
const formValues = event => Object.fromEntries(new FormData(event.currentTarget));

function PlanForm({ data, date, mode, revision, onSave, busy }) {
  const initialRule = revision?.recurrence;
  const [examChoice, setExam] = useState('');
  const [subjectChoice, setSubject] = useState('');
  const [kind, setKind] = useState(initialRule?.kind || 'once');
  const exam = data.exams.find(e => e.id === examChoice) || data.exams[0];
  const subjects = data.subjects.filter(s => data.examSubjects.some(x => x.examId === exam?.id && x.subjectId === s.id));
  const subject = subjects.find(s => s.id === subjectChoice) || subjects[0];
  const topics = data.topics.filter(t => t.subjectId === subject?.id);
  const syllabuses = data.syllabuses.filter(s => s.examId === exam?.id && s.subjectId === subject?.id && s.isActive !== false);
  const items = data.items.filter(i => syllabuses.some(s => s.id === i.syllabusId));
  const choices = [
    { value: '', label: 'No linked topic' },
    ...items.map(i => ({ value: 'item:' + i.id, label: (data.topics.find(t => t.id === i.topicId)?.title || 'Syllabus item') + ' · syllabus' })),
    ...topics.map(t => ({ value: 'topic:' + t.id, label: t.title + ' · ' + labelState(t.provenance) })),
  ];
  const compatibleRoadmapItems = data.roadmapItems.filter(i => {
    const roadmap = data.roadmaps.find(r => r.id === i.roadmapId);
    const topic = data.topics.find(t => t.id === i.topicId);
    const item = data.items.find(s => s.id === i.syllabusItemId);
    const target = data.targets.find(t => t.id === i.targetId);
    return roadmap && (!roadmap.examId || roadmap.examId === exam?.id)
      && (!i.topicId || topic?.subjectId === subject?.id)
      && (!i.syllabusItemId || syllabuses.some(s => s.id === item?.syllabusId))
      && (!i.targetId || (target?.examSlug === exam?.slug && (!target.subjectSlug || target.subjectSlug === subject?.slug)));
  });
  const request = useRef(key());
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const f = formValues(event);
    const [type, id] = (f.topic || '').split(':');
    const item = type === 'item' ? data.items.find(i => i.id === id) : null;
    const payload = {
      title: f.title, examId: exam?.id, subjectId: subject?.id,
      topicId: item?.topicId || (type === 'topic' ? id : null), syllabusItemId: item?.id || null,
      targetId: f.target || null, roadmapItemId: f.roadmapItem || null,
      plannedMinutes: Number(f.minutes), date: f.date, notes: f.notes || '', requestKey: request.current,
    };
    if (mode !== 'task') {
      const recurrence = { kind, startDate: f.date, endDate: f.endDate || null, interval: Number(f.interval || 1) };
      if (kind === 'weekly') recurrence.weekdays = new FormData(form).getAll('weekday').map(Number);
      if (kind === 'custom') recurrence.dates = (f.customDates || '').split(',').map(d => d.trim()).filter(Boolean);
      payload.recurrence = recurrence;
      payload.localTime = f.time || null;
      if (mode === 'revision') {
        payload.ruleId = revision.ruleId;
        payload.effectiveDate = f.date;
      }
    }
    const result = await onSave(mode === 'task' ? 'task_create' : mode === 'revision' ? 'rule_revise' : 'rule_create', payload);
    if (result) { request.current = key(); form.reset(); setKind('once'); }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      {mode === 'revision' && <p className="text-sm">This revision applies to future ungenerated dates. Existing tasks stay unchanged.</p>}
      {mode !== 'revision' && <Input id={'plan-title-' + mode} label="Task title" name="title" required maxLength={200} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {mode !== 'revision' && <>
        <Select id={'plan-exam-' + mode} label="Examination" value={exam?.id || ''} options={options(data.exams)}
          onChange={e => { setExam(e.target.value); setSubject(''); }} />
        <Select id={'plan-subject-' + mode} label="Subject" value={subject?.id || ''} options={options(subjects)}
          onChange={e => setSubject(e.target.value)} />
        <Select key={subject?.id + exam?.id} id={'plan-topic-' + mode} label="Topic or syllabus requirement" name="topic" options={choices} />
        <Select id={'plan-target-' + mode} label="Target" name="target" options={[
          { value: '', label: 'No target' }, ...data.targets.filter(t => t.examSlug === exam?.slug
            && (!t.subjectSlug || t.subjectSlug === subject?.slug)).map(t => ({ value: t.id, label: t.title })),
        ]} />
        <Select id={'plan-roadmap-' + mode} label="Roadmap item" name="roadmapItem" options={[
          { value: '', label: 'No roadmap item' }, ...compatibleRoadmapItems.map(i => ({
            value: i.id, label: (data.roadmaps.find(r => r.id === i.roadmapId)?.title || 'Roadmap') + ' · '
              + (data.topics.find(t => t.id === i.topicId)?.title || data.targets.find(t => t.id === i.targetId)?.title
                || data.topics.find(t => t.id === data.items.find(s => s.id === i.syllabusItemId)?.topicId)?.title || 'Item'),
          })),
        ]} />
        </>}
        <Input id={'plan-date-' + mode} label={mode === 'revision' ? 'Effective date' : 'Date / start date'}
          name="date" type="date" defaultValue={date} required />
        <Input id={'plan-minutes-' + mode} label="Planned minutes" name="minutes" type="number" min={1} max={1440} defaultValue={revision?.plannedMinutes || 60} required />
      </div>
      {mode === 'task' ? <Textarea id="plan-notes" label="Private notes" name="notes" rows={2} /> : <>
        <Select id={'plan-kind-' + mode} label="Recurrence" value={kind} onChange={e => setKind(e.target.value)}
          options={[['once','One time'],['daily','Daily'],['weekly','Weekly'],['custom','Custom dates']].map(([value,label]) => ({ value,label }))} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Input id={'plan-end-' + mode} label="End date (optional)" name="endDate" type="date" defaultValue={initialRule?.endDate || ''} />
          <Input id={'plan-time-' + mode} label="Planned time (optional)" name="time" type="time" defaultValue={revision?.localTime || ''} />
          {['daily','weekly'].includes(kind) && <Input id={'plan-interval-' + mode} label="Repeat every N days / weeks"
            name="interval" type="number" min={1} max={365} defaultValue={initialRule?.interval || 1} required />}
        </div>
        {kind === 'weekly' && <fieldset><legend className="text-xs">Weekdays</legend>
          <div className="flex flex-wrap gap-3">{weekdays.map((d, i) => <label key={d} className="text-sm">
            <input type="checkbox" name="weekday" value={i + 1}
              defaultChecked={initialRule?.weekdays ? initialRule.weekdays.map(Number).includes(i + 1) : weekday(date) === i + 1} /> {d}
          </label>)}</div></fieldset>}
        {kind === 'custom' && <Textarea id={'plan-custom-dates-' + mode} label="Dates (YYYY-MM-DD, comma separated)"
          name="customDates" defaultValue={initialRule?.dates?.join(', ') || ''} required />}
      </>}
      <Button type="submit" disabled={busy || !subject}>{mode === 'task' ? 'Schedule task' : mode === 'revision' ? 'Save future revision' : 'Save timetable rule'}</Button>
    </form>
  );
}

function PlanningTools({ data, date, run, busy }) {
  const [subject, setSubject] = useState('');
  const [exam, setExam] = useState('');
  const targetRequest = useRef(key());
  const roadmapRequest = useRef(key());
  const itemRequests = useRef({});
  const selectedExam = data.exams.find(e => e.id === exam) || data.exams[0];
  const subjects = data.subjects.filter(s => data.examSubjects.some(x => x.examId === selectedExam?.id && x.subjectId === s.id));
  const selectedSubject = subjects.find(s => s.id === subject) || subjects[0];
  const syllabuses = data.syllabuses.filter(s => s.examId === selectedExam?.id && s.subjectId === selectedSubject?.id && s.isActive !== false);
  const items = data.items.filter(i => syllabuses.some(s => s.id === i.syllabusId));
  const counts = coverage(items, data.itemProgress);
  async function submitTopic(e) {
    e.preventDefault(); const form = e.currentTarget; const f = formValues(e);
    if (await run('topic_create', { title: f.title, subjectId: selectedSubject?.id })) form.reset();
  }
  async function submitRoadmap(e) {
    e.preventDefault(); const form = e.currentTarget; const f = formValues(e);
    if (await run('roadmap_create', { title: f.title, examId: selectedExam?.id, startDate: f.start, deadline: f.deadline || null, requestKey: roadmapRequest.current })) {
      roadmapRequest.current = key(); form.reset();
    }
  }
  async function submitTarget(e) {
    e.preventDefault(); const form = e.currentTarget; const f = formValues(e);
    if (await run('target_create', { title: f.title, examId: selectedExam?.id,
      subjectId: f.scope === 'subject' ? selectedSubject?.id : null, date: f.date,
      targetType: f.type, requestKey: targetRequest.current })) {
      targetRequest.current = key(); form.reset();
    }
  }
  async function addItem(e, roadmapId) {
    e.preventDefault(); const form = e.currentTarget; const f = formValues(e);
    const [type, id] = (f.link || '').split(':');
    itemRequests.current[roadmapId] ??= key();
    if (await run('roadmap_item', { roadmapId, requestKey: itemRequests.current[roadmapId], topicId: type === 'topic' ? id : null,
      syllabusItemId: type === 'item' ? id : null, targetId: type === 'target' ? id : null,
      sortOrder: data.roadmapItems.filter(i => i.roadmapId === roadmapId).length })) { delete itemRequests.current[roadmapId]; form.reset(); }
  }
  const states = PROGRESS_STATES.map(s => ({ value: s, label: labelState(s) }));
  return <div className="space-y-3">
    <details className="rounded-md border border-[var(--crow-border)] p-3">
      <summary className="cursor-pointer font-semibold">Syllabus and topics</summary>
      <div className="mt-3 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select id="syllabus-exam" label="Examination" value={selectedExam?.id || ''} options={options(data.exams)}
            onChange={e => { setExam(e.target.value); setSubject(''); }} />
          <Select id="syllabus-subject" label="Subject" value={selectedSubject?.id || ''} options={options(subjects)}
            onChange={e => setSubject(e.target.value)} />
        </div>
        {items.length ? <>
          <p className="text-sm">Coverage · Studied {counts.studied}/{counts.total} · Practiced {counts.practiced}/{counts.total} · Revised {counts.revised}/{counts.total}</p>
          {syllabuses.map(s => <p key={s.id} className="text-xs">Syllabus · {labelState(s.reviewStatus)}</p>)}
          {items.map(i => <div key={i.id} className="space-y-2 rounded border border-[var(--crow-border)] p-3">
            <strong>{data.topics.find(t => t.id === i.topicId)?.title}</strong>
            <p className="text-xs">{i.requiredDepth}</p>
            <Select id={'foundation-' + i.id} label="Shared foundation" options={states}
              value={data.topicProgress.find(p => p.topicId === i.topicId)?.state || 'not_started'} disabled={busy}
              onChange={e => run('topic_progress', { topicId: i.topicId, state: e.target.value })} />
            <Select id={'depth-' + i.id} label="Exam-specific progress" options={states}
              value={data.itemProgress.find(p => p.syllabusItemId === i.id)?.state || 'not_started'} disabled={busy}
              onChange={e => run('item_progress', { syllabusItemId: i.id, state: e.target.value })} />
          </div>)}
        </> : <p className="text-sm">No verified syllabus is available for this selection. Add private topics for personal planning.</p>}
        {data.topics.filter(t => t.subjectId === selectedSubject?.id && t.provenance === 'user_defined').map(t =>
          <Select key={t.id} id={'private-topic-' + t.id} label={t.title + ' · private topic'} options={states}
            value={data.topicProgress.find(p => p.topicId === t.id)?.state || 'not_started'} disabled={busy}
            onChange={e => run('topic_progress', { topicId: t.id, state: e.target.value })} />)}
        <form onSubmit={submitTopic} className="flex flex-wrap items-end gap-2">
          <Input id="private-topic-title" label="New private topic" name="title" required maxLength={200} />
          <Button type="submit" disabled={busy || !selectedSubject}>Add topic</Button>
        </form>
      </div>
    </details>
    <details className="rounded-md border border-[var(--crow-border)] p-3">
      <summary className="cursor-pointer font-semibold">Personal roadmaps</summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs">New roadmaps use the examination selected above. Roadmaps remain private.</p>
        <form onSubmit={submitTarget} className="grid gap-3 sm:grid-cols-2">
          <Input id="calendar-target-title" label="Target or milestone title" name="title" required maxLength={200} />
          <Input id="calendar-target-date" label="Deadline" name="date" type="date" required />
          <Select id="calendar-target-type" label="Target type" name="type"
            options={['milestone','syllabus','revision','pyq','exam_date'].map(value => ({ value, label: labelState(value) }))} />
          <Select id="calendar-target-scope" label="Scope" name="scope" options={[
            { value: 'exam', label: 'Entire examination' }, { value: 'subject', label: 'Selected subject' },
          ]} />
          <Button type="submit" disabled={busy || !selectedExam}>Create target</Button>
        </form>
        <form onSubmit={submitRoadmap} className="grid gap-3 sm:grid-cols-3">
          <Input id="roadmap-title" label="Roadmap title" name="title" required maxLength={200} />
          <Input id="roadmap-start" label="Start date" name="start" type="date" defaultValue={date} required />
          <Input id="roadmap-deadline" label="Deadline (optional)" name="deadline" type="date" />
          <Button type="submit" disabled={busy || !selectedExam}>Create roadmap</Button>
        </form>
        {data.roadmaps.map(r => <div key={r.id} className="space-y-2 rounded border border-[var(--crow-border)] p-3">
          <strong>{r.title}</strong><p className="text-xs">{r.startDate} · Deadline {r.deadline || 'not set'}</p>
          {data.roadmapItems.filter(i => i.roadmapId === r.id).map(i => <p key={i.id} className="text-sm">
            {data.topics.find(t => t.id === i.topicId)?.title || data.topics.find(t => t.id === data.items.find(s => s.id === i.syllabusItemId)?.topicId)?.title
              || data.targets.find(t => t.id === i.targetId)?.title || 'Item'}</p>)}
          <form onSubmit={e => addItem(e, r.id)} className="space-y-2">
            <Select id={'roadmap-link-' + r.id} label="Syllabus, topic or milestone" name="link" required options={[
              { value: '', label: 'Choose an item' },
              ...data.topics.map(t => ({ value: 'topic:' + t.id, label: t.title + ' · topic' })),
              ...data.items.map(i => ({ value: 'item:' + i.id, label: (data.topics.find(t => t.id === i.topicId)?.title || 'Item') + ' · syllabus' })),
              ...data.targets.filter(t => t.targetType === 'milestone' && (!t.roadmapId || t.roadmapId === r.id))
                .map(t => ({ value: 'target:' + t.id, label: t.title + ' · milestone' })),
            ]} />
            <Button type="submit" size="sm" disabled={busy}>Link item</Button>
          </form>
        </div>)}
      </div>
    </details>
  </div>;
}

function TaskRow({ task, date, busy, run, update, subjectId }) {
  const { openTimer } = useStudyTimer();
  const [moveDate, setMoveDate] = useState(date);
  const request = useRef(key());
  const inactive = task.scheduleState === 'cancelled';
  async function changeStatus() {
    const states = ['pending', 'in_progress', 'completed'];
    await update(task, { status: states[(states.indexOf(task.status) + 1) % states.length] });
  }
  async function schedule(action) {
    if (action === 'task_cancel' && !window.confirm('Cancel this occurrence? Its history will remain.')) return;
    const result = await run(action, { taskId: task.id, version: task.scheduleVersion || 1,
      date: moveDate, requestKey: request.current });
    if (result) request.current = key();
  }
  return <div className="space-y-2 rounded-md border border-[var(--crow-border)] p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><strong>{task.title}</strong>
      <Badge>{inactive ? 'Cancelled' : labelState(task.status)}</Badge></div>
    <p className="text-xs text-[var(--crow-text-muted)]">{task.examSlug} · {task.subjectSlug} · {task.plannedTime ? task.plannedTime.slice(0, 5) + ' · ' : ''}{task.plannedMinutes} planned min · {task.recordedMinutes || 0} recorded min</p>
    {task.notes && <p className="text-sm">Private note · {task.notes}</p>}
    {!inactive && <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" disabled={busy} onClick={changeStatus}>Change status</Button>
      <Button size="sm" variant="secondary" disabled={!subjectId} onClick={() => openTimer({
        subjectId, taskId:task.id, topicId:task.topicId || '',
      })}>Study this task</Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => update(task, { recordedMinutes: (task.recordedMinutes || 0) + 15 })}>+15 min manual</Button>
    </div>}
    {!inactive && task.status !== 'completed' && <details>
      <summary className="cursor-pointer text-xs">Reschedule or cancel</summary>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <Input id={'move-' + task.id} label="New date" type="date" value={moveDate} onChange={e => setMoveDate(e.target.value)} />
        <Button size="sm" variant="secondary" disabled={busy || !moveDate} onClick={() => schedule('task_move')}>Move</Button>
        <Button size="sm" variant="danger" disabled={busy} onClick={() => schedule('task_cancel')}>Cancel occurrence</Button>
      </div>
    </details>}
  </div>;
}

export function PreparationCalendarPage() {
  const { user } = useAuth();
  const today = useStudyDate();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today);
  const range = useMemo(() => monthRange(month), [month]);
  const [data, setData] = useState(empty);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editingRule, setEditingRule] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    getPreparationWorkspace(user.id, range.first, range.last).then(result => {
      if (active) setData(result);
    }).catch(e => { if (active) { setData(empty); setError(e.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user.id, range.first, range.last, reload]);
  async function run(action, payload) {
    setBusy(true); setError('');
    try {
      const result = await changePreparationWorkspace(user.id, action, payload);
      setReload(v => v + 1);
      if (action === 'rule_revise') setEditingRule('');
      return result;
    } catch (e) { setError(e.message); return null; }
    finally { setBusy(false); }
  }
  async function update(task, patch) {
    setBusy(true); setError('');
    try { await updatePreparationTask(user.id, task.id, patch); setReload(v => v + 1); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  function goMonth(day) { setMonth(day); setSelected(day); setError(''); }
  const days = [];
  for (let d = range.first; d <= range.last; d = addDays(d, 1)) days.push(d);
  function previews(day) {
    return data.rules.flatMap(rule => {
      const rev = data.revisions.filter(v => v.ruleId === rule.id && v.effectiveDate <= day)
        .sort((a,b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];
      if (!rev || !recurrenceMatches(rev.recurrence, day)
        || data.tasks.some(t => t.timetableRuleId === rule.id && t.nominalDate === day)) return [];
      return [{ rule, rev }];
    });
  }
  const tasks = data.tasks.filter(t => t.taskDate === selected);
  const events = data.events.filter(e => e.oldDate === selected && e.kind !== 'materialized');
  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><Link to="/preparation" className="text-sm underline">My Preparation</Link>
        <h1 className="text-2xl font-bold">Preparation Calendar</h1>
        <p className="text-sm text-[var(--crow-text-secondary)]">Plan and review your preparation by date · Asia/Kolkata</p></div>
      <Button variant="secondary" onClick={() => goMonth(today)}>Today</Button>
    </div>
    <LearningConnections day={selected}/>
    <AcademyDay day={selected}/>
    {error && <Alert tone="error">{error}</Alert>}
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" variant="secondary" onClick={() => goMonth(range.previous)}>Previous month</Button>
        <h2 className="font-semibold">{new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(range.first + 'T12:00:00Z'))}</h2>
        <Button size="sm" variant="secondary" onClick={() => goMonth(range.next)}>Next month</Button>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {weekdays.map(d => <div key={d} className="text-center text-xs text-[var(--crow-text-muted)]">{d}</div>)}
        {Array.from({ length: weekday(range.first) - 1 }, (_, i) => <span key={'blank' + i} />)}
        {days.map(d => {
          const scheduled = data.tasks.filter(t => t.taskDate === d && t.scheduleState !== 'cancelled');
          const planned = previews(d).length;
          const deadlines = data.targets.filter(t => t.targetDate === d).length;
          return <button key={d} type="button" aria-pressed={d === selected} aria-label={d + ', ' + scheduled.length + ' tasks, ' + planned + ' planned recurrences'}
            onClick={() => setSelected(d)}
            className={'min-h-14 rounded border p-1 text-left text-xs sm:min-h-20 sm:p-2 ' + (d === selected
              ? 'border-[var(--crow-accent)] bg-[var(--crow-bg-surface)]' : 'border-[var(--crow-border)]')}>
            <span className="font-semibold">{Number(d.slice(-2))}{d === today ? ' · Today' : ''}</span>
            <span className="mt-1 block text-[var(--crow-text-muted)]">{scheduled.filter(t => t.status === 'completed').length}/{scheduled.length} done</span>
            {planned > 0 && <span className="block">{planned} planned</span>}
            {deadlines > 0 && <span className="block">{deadlines} deadlines</span>}
          </button>;
        })}
      </div>
    </Card>
    {loading ? <p>Loading calendar…</p> : <>
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">{selected} · Daily preparation</h2>
        {data.targets.filter(t=>t.targetDate===selected).map(t=><p key={t.id} className="text-sm">
          Deadline · {t.title} · {t.examSlug}</p>)}
        {tasks.length === 0 && <p className="text-sm">No recorded tasks for this date.</p>}
        {tasks.map(t => <TaskRow key={t.id} task={t} date={selected} busy={busy} run={run} update={update}
          subjectId={data.subjects.find(s => s.slug === t.subjectSlug)?.id} />)}
        {events.map(e => <p key={e.id} className="text-xs text-[var(--crow-text-muted)]">
          {labelState(e.kind)} occurrence{e.newDate ? ' to ' + e.newDate : ''} · history retained
        </p>)}
        {previews(selected).map(({ rule }) => <div key={rule.id} className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">{rule.title} · planned recurrence</span>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => run('schedule_generate', {
            ruleId: rule.id, startDate: selected, endDate: selected,
          })}>Add occurrence</Button>
        </div>)}
        <StudyDayDiary day={selected} tasks={tasks} topics={data.topics} subjects={data.subjects} />
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">Plan this date</h2>
        <PlanForm data={data} date={selected} mode="task" onSave={run} busy={busy} />
      </Card>
      <Card className="space-y-3">
        <details><summary className="cursor-pointer font-semibold">Recurring timetable</summary>
          <div className="mt-3 space-y-4">
            {data.rules.map(r => <div key={r.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{r.title}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => run('schedule_generate', {
                  ruleId: r.id, startDate: range.first, endDate: range.last,
                })}>Apply to month</Button>
                <Button size="sm" variant="secondary" onClick={() => setEditingRule(r.id)}>Revise</Button>
              </div>
            </div>)}
            {editingRule && <div className="space-y-2">
              <h3>Revise future recurrence</h3>
              <PlanForm key={editingRule} data={data} date={selected < today ? today : selected} mode="revision"
                revision={{ ruleId: editingRule, ...data.revisions.filter(v => v.ruleId === editingRule)
                  .sort((a,b) => b.effectiveDate.localeCompare(a.effectiveDate))[0] }} onSave={run} busy={busy} />
              <Button variant="ghost" onClick={() => setEditingRule('')}>Close revision</Button>
            </div>}
            <h3 className="font-medium">New timetable rule</h3>
            <PlanForm data={data} date={selected} mode="rule" onSave={run} busy={busy} />
          </div>
        </details>
      </Card>
      <PlanningTools data={data} date={selected} run={run} busy={busy} />
    </>}
  </div>;
}
