import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useStudyTimer } from '../../context/StudyTimerContext';
import { getPreparationWorkspace, listPreparationData } from '../../lib/dataAdapter';
import { changeStudy, getSharedStudy } from '../../lib/study/service';
import { studyDate } from '../../lib/studyDate';
import { formatDuration } from '../../lib/study/analytics';
import { Alert, Button, Card, Input } from '../../components/ui/Primitives';

export function PreparationSharing() {
  const { user } = useAuth();
  const { snapshot, refresh } = useStudyTimer();
  const [records,setRecords] = useState(null), [error,setError] = useState(''), [saved,setSaved] = useState(false);
  const [form,setForm] = useState(null), [day,setDay] = useState('');
  useEffect(() => {
    let active = true;
    const today = studyDate();
    Promise.all([listPreparationData(user.id),getPreparationWorkspace(user.id,today,today)])
      .then(([prep,workspace]) => { if (active) setRecords({ tasks:prep.tasks,
        topics:workspace.topics.filter(t => t.ownerId === user.id) }); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [user.id]);
  useEffect(() => {
    if (snapshot) setForm({ enabled:!!snapshot.share.enabled, duration:!!snapshot.share.showDuration,
      progress:!!snapshot.share.showProgress, streaks:!!snapshot.share.showStreaks,
      days:[...snapshot.shareDays], tasks:[...snapshot.shareTasks], topics:[...snapshot.shareTopics] });
  }, [snapshot]);
  const toggle = (field,value) => { setSaved(false); setForm(f => ({ ...f,
    [field]:f[field].includes(value) ? f[field].filter(v => v !== value) : [...f[field],value] })); };
  async function submit(e) {
    e.preventDefault(); setError(''); setSaved(false);
    try { await changeStudy(user.id,'share',form); await refresh(); setSaved(true); }
    catch (err) { setError(err.message); }
  }
  return <Card className="space-y-3">
    <h2 className="font-semibold">Preparation sharing</h2>
    <p className="text-sm text-[var(--crow-text-secondary)]">Choose exactly what authenticated visitors can explore. Private Mode always blocks access. Notes and documents are never included.</p>
    {error && <Alert tone="error">{error}</Alert>}
    {form && records ? <form className="space-y-3" onSubmit={submit}>
      {[['enabled','Enable selected preparation sharing'],['duration','Share all study duration by date and subject'],
        ['progress','Share aggregate syllabus progress'],['streaks','Share streaks and preparation days']].map(([key,label]) =>
        <label key={key} className="flex gap-2 text-sm"><input type="checkbox" checked={form[key]}
          onChange={e => { setSaved(false); setForm(f => ({ ...f,[key]:e.target.checked })); }}/>{label}</label>)}
      <details><summary className="cursor-pointer font-medium">Select dates, tasks and topics</summary>
        <div className="space-y-3 mt-3">
          <div className="flex items-end gap-2"><Input id="share-day" label="Shared date" type="date" value={day}
            onChange={e => setDay(e.target.value)}/><Button size="sm" disabled={!day || form.days.includes(day)}
            onClick={() => { toggle('days',day); setDay(''); }}>Add date</Button></div>
          {form.days.map(d => <button type="button" key={d} className="mr-3 text-xs underline" onClick={() => toggle('days',d)}>{d} ×</button>)}
          {[['tasks',records.tasks,'title'],['topics',records.topics,'title']].map(([field,rows,label]) =>
            <fieldset key={field}><legend className="text-sm font-medium">Share {field}</legend>
              <div className="max-h-44 overflow-auto space-y-1">{rows.map(r => <label key={r.id} className="flex gap-2 text-sm">
                <input type="checkbox" checked={form[field].includes(r.id)} onChange={() => toggle(field,r.id)}/>
                {r[label]} {r.taskDate ? '· ' + r.taskDate : ''}</label>)}</div>
            </fieldset>)}
        </div>
      </details>
      <Button type="submit" size="sm">Save sharing permissions</Button>{saved && <span role="status" className="ml-2 text-sm">Saved</span>}
    </form> : <p>Loading sharing settings…</p>}
  </Card>;
}

export function SharedPreparationExplorer({ handle }) {
  const { user } = useAuth();
  const [data,setData] = useState(null), [error,setError] = useState(''), [day,setDay] = useState('');
  useEffect(() => {
    let active = true, serial = 0;
    const load = () => {
      const request = ++serial;
      getSharedStudy(handle,user?.id).then(v => { if (active && request === serial) { setData(v); setError(''); } })
        .catch(() => { if (active && request === serial) { setData(null); setError('Shared preparation unavailable.'); } });
    };
    setData(null); setDay(''); load();
    window.addEventListener('focus',load);
    return () => { active = false; window.removeEventListener('focus',load); };
  }, [handle,user?.id]);
  if (!data) return error ? <p role="alert">{error}</p> : null;
  const days = [...new Set([...data.days,...data.tasks.map(t => t.date),...data.topics.map(t => t.date).filter(Boolean),
    ...(data.metrics?.duration?.byDay || []).map(d => d.day)])].sort().reverse();
  const selected = day || days[0];
  return <Card className="space-y-3">
    <h2 className="font-semibold">Explore shared preparation</h2>
    {data.metrics?.duration && <p className="text-sm">Total study · {formatDuration(data.metrics.duration.seconds * 1000)}</p>}
    {data.metrics?.duration?.bySubject?.map(s => <p key={s.subjectId || s.name} className="text-sm">
      {s.name || s.subjectId || 'Unclassified subject'} · {formatDuration(s.seconds * 1000)}</p>)}
    {data.metrics?.streaks && <p className="text-sm">Current streak · {data.metrics.streaks.current} days ·
      {' '}Longest · {data.metrics.streaks.longest} days · {data.metrics.streaks.days} preparation days</p>}
    {data.metrics?.progress && <p className="text-sm">Studied foundations · {data.metrics.progress.foundations} ·
      {' '}Practiced requirements · {data.metrics.progress.practiced} · Revised · {data.metrics.progress.revised}</p>}
    {data.metrics?.progress?.syllabuses?.map(s => <p key={s.exam + s.subject} className="text-sm">
      {s.exam} · {s.subject} · Studied {s.studied}/{s.total} · Practiced {s.practiced}/{s.total} · Revised {s.revised}/{s.total}</p>)}
    {data.topics.map((t,i) => <p key={i} className="text-sm">{t.title} · {t.state.replaceAll('_',' ')}</p>)}
    {days.length > 0 && <><label className="text-sm">Explore date
      <select className="ml-2 rounded border p-1 bg-[var(--crow-bg-main)]" value={selected} onChange={e => setDay(e.target.value)}>
        {days.map(d => <option key={d}>{d}</option>)}</select></label>
      {data.metrics?.duration?.byDay?.find(d => d.day === selected) &&
        <p className="text-sm">{formatDuration(data.metrics.duration.byDay.find(d => d.day === selected).seconds * 1000)} studied</p>}
      {data.tasks.filter(t => t.date === selected).map(t => <p key={t.id} className="text-sm">{t.title} · {t.status}</p>)}
      {data.topics.filter(t => t.date === selected).map((t,i) => <p key={i} className="text-sm">{t.title} · {t.state.replaceAll('_',' ')}</p>)}
    </>}
  </Card>;
}
