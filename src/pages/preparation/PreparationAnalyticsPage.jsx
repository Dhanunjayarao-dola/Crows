import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useStudyTimer } from '../../context/StudyTimerContext';
import { getPreparationWorkspace, listPreparationData } from '../../lib/dataAdapter';
import { studyDate } from '../../lib/studyDate';
import { formatDuration, studyAnalytics } from '../../lib/study/analytics';
import { coverage } from '../../lib/preparation/calendar';
import { Alert, Card } from '../../components/ui/Primitives';

export function PreparationAnalyticsPage() {
  const { user } = useAuth();
  const { snapshot, error: studyError } = useStudyTimer();
  const [data,setData] = useState(null), [error,setError] = useState('');
  useEffect(() => {
    let active = true;
    const day = studyDate();
    Promise.all([listPreparationData(user.id),getPreparationWorkspace(user.id,day,day)])
      .then(([prep,catalog]) => { if (active) setData({ ...catalog, allTasks:prep.tasks }); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [user.id, snapshot]);
  const analytics = studyAnalytics(snapshot || {},data?.allTasks || []);
  return <div className="space-y-5">
    <div><Link to="/preparation" className="text-sm underline">My Preparation</Link>
      <h1 className="text-2xl font-bold">Preparation analytics</h1>
      <p className="text-sm text-[var(--crow-text-secondary)]">Private study history · Asia/Kolkata</p></div>
    {(error || studyError) && <Alert tone="error">{error || studyError}</Alert>}
    {!snapshot || !data ? <p>Loading study history…</p> : <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[['Total study',formatDuration(analytics.total)],['Current streak',analytics.current + ' days'],
          ['Longest streak',analytics.longest + ' days'],['Preparation days',analytics.days]].map(([label,value]) =>
          <Card key={label}><p className="text-xs text-[var(--crow-text-muted)]">{label}</p>
            <p className="mt-2 text-xl font-semibold">{value}</p></Card>)}
      </div>
      <Card className="space-y-3"><h2 className="font-semibold">Study by subject</h2>
        {analytics.bySubject.size === 0 && <p>No recorded study yet.</p>}
        {[...analytics.bySubject].map(([id,ms]) => <div key={id} className="space-y-1">
          <div className="flex justify-between text-sm"><span>{data.subjects.find(s => s.id === id || s.slug === id)?.name || id}</span>
            <span>{formatDuration(ms)}</span></div>
          <div className="h-2 rounded bg-[var(--crow-bg-main)]"><div className="h-full rounded bg-[var(--crow-accent)]"
            style={{ width: (100 * ms / analytics.total) + '%' }}/></div>
        </div>)}
      </Card>
      <Card className="space-y-3"><h2 className="font-semibold">Syllabus coverage</h2>
        <p className="text-xs text-[var(--crow-text-muted)]">Reviewed active syllabus leaf requirements. Study, practice and revision are counted separately.</p>
        {data.syllabuses.filter(s => s.isActive !== false).length === 0 && <p>No reviewed active syllabuses yet.</p>}
        {data.syllabuses.filter(s => s.isActive !== false).map(s => {
          const c = coverage(data.items.filter(i => i.syllabusId === s.id),data.itemProgress);
          return <div key={s.id} className="text-sm"><strong>{data.exams.find(e => e.id === s.examId)?.name} ·
            {' '}{data.subjects.find(x => x.id === s.subjectId)?.name}</strong>
            <p>Studied {c.studied}/{c.total} · Practiced {c.practiced}/{c.total} · Revised {c.revised}/{c.total}</p></div>;
        })}
      </Card>
      <p className="text-xs text-[var(--crow-text-muted)]">A preparation day has positive saved study time or legacy manual minutes. Current streak may end yesterday. Pauses and video viewing are excluded.</p>
    </>}
  </div>;
}
