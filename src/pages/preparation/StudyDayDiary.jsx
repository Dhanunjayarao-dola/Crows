import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useStudyTimer } from '../../context/StudyTimerContext';
import { changeStudy } from '../../lib/study/service';
import { studyAnalytics, formatDuration } from '../../lib/study/analytics';
import { studyDate } from '../../lib/studyDate';
import { Button, Input, Select, Textarea } from '../../components/ui/Primitives';

export function StudyDayDiary({ day, tasks, topics, subjects }) {
  const { user } = useAuth();
  const { snapshot, refresh, openTimer } = useStudyTimer();
  const [note,setNote] = useState(''), [error,setError] = useState(''), [busy,setBusy] = useState(false);
  const [subject,setSubject] = useState(''), [minutes,setMinutes] = useState(30);
  const request = useRef(crypto.randomUUID());
  const saved = snapshot?.diary.find(d => d.day === day)?.note || '';
  useEffect(() => { setNote(saved); setError(''); }, [day, saved]);
  const totals = studyAnalytics(snapshot || {}, tasks);
  const seconds = (totals.byDay.get(day) || 0) / 1000;
  const sessionIds = new Set((snapshot?.sessions || []).filter(s => s.state === 'saved').map(s => s.id));
  const topicIds = new Set([
    ...tasks.filter(t => t.status === 'completed').map(t => t.topicId),
    ...(snapshot?.sessions || []).filter(s => sessionIds.has(s.id) && (snapshot?.intervals || [])
      .some(i => i.sessionId === s.id && studyAnalytics({ sessions:[s], intervals:[i] }).byDay.has(day))).map(s => s.topicId),
  ].filter(Boolean));
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { await changeStudy(user.id,'diary',{ day, note }); await refresh(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function addManual(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await changeStudy(user.id,'manual',{ id:request.current, day, subjectId:subject, minutes:Number(minutes) });
      request.current = crypto.randomUUID(); await refresh();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function removeManual(id) {
    if (!window.confirm('Remove this manual study entry?')) return;
    try { await changeStudy(user.id,'remove_manual',{ id }); await refresh(); }
    catch (err) { setError(err.message); }
  }
  return <section className="space-y-3 border-t border-[var(--crow-border)] pt-4">
    <div className="flex flex-wrap justify-between items-center gap-2">
      <h3 className="font-semibold">Daily diary</h3>
      <Button size="sm" variant="secondary" onClick={() => openTimer()}>Log additional study</Button>
    </div>
    <p className="text-sm text-[var(--crow-text-secondary)]">
      {tasks.filter(t => t.status === 'completed').length} completed ·
      {' '}{tasks.filter(t => t.status === 'in_progress').length} partial ·
      {' '}{tasks.filter(t => t.status === 'pending').length} pending · {formatDuration(seconds * 1000)} recorded
    </p>
    {topicIds.size > 0 && <p className="text-sm">Topics covered · {topics.filter(t => topicIds.has(t.id)).map(t => t.title).join(', ') || 'Linked study topics'}</p>}
    <form onSubmit={save} className="space-y-2">
      <Textarea id="daily-private-note" label="Private daily notes" value={note} maxLength={10000}
        onChange={e => setNote(e.target.value)} disabled={!snapshot}/>
      <Button type="submit" size="sm" disabled={!snapshot || busy || note === saved}>Save private note</Button>
      {error && <p role="alert">{error}</p>}
    </form>
    {(snapshot?.manual || []).filter(m => m.day === day).map(m => <div key={m.id} className="text-sm">
      Manual study · {subjects.find(s => s.id === m.subjectId)?.name || 'Subject'} · {m.minutes} min
      {' '}<button type="button" className="underline text-xs" onClick={() => removeManual(m.id)}>Remove</button>
    </div>)}
    {day <= studyDate() && <details><summary className="cursor-pointer text-sm">Add past or additional study</summary>
      <form onSubmit={addManual} className="mt-2 flex flex-wrap items-end gap-2">
        <Select id="manual-subject" label="Subject" value={subject} onChange={e => setSubject(e.target.value)}
          options={[{ value:'',label:'Choose subject' }, ...subjects.map(s => ({ value:s.id,label:s.name }))]}/>
        <Input id="manual-minutes" label="Minutes" type="number" min={1} max={1440} value={minutes}
          onChange={e => setMinutes(e.target.value)} required/>
        <Button type="submit" size="sm" disabled={!subject || busy || !snapshot}>Add manual entry</Button>
      </form>
    </details>}
  </section>;
}
