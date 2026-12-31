import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Move, Pause, Play, Square, Timer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStudyTimer } from '../../context/StudyTimerContext';
import { getPreparationWorkspace } from '../../lib/dataAdapter';
import { studyDate } from '../../lib/studyDate';
import { formatDuration } from '../../lib/study/analytics';
import { Button, Select } from '../ui/Primitives';
import './timer.css';

const clamp = (n,a,b) => Math.min(Math.max(n,a),Math.max(a,b));
export function TimerWidget() {
  const { user } = useAuth();
  const { snapshot, session, elapsed, error, busy, mode, setMode, draft, setDraft, transition } = useStudyTimer();
  const [catalog,setCatalog] = useState(null);
  const [catalogError,setCatalogError] = useState('');
  const [geometry,setGeometry] = useState({ x: null, y: null, size: 190 });
  const panel = useRef(null), gesture = useRef(null);
  const key = 'crow_timer_ui_' + user?.id;
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key) || 'null');
      if (v && Number.isFinite(v.size)) setGeometry({ x: v.x, y: v.y, size: clamp(v.size,130,320) });
    } catch { /* UI preferences are optional. */ }
  }, [key]);
  useEffect(() => {
    if (mode !== 'expanded' || !user?.id) return;
    let active = true;
    const today = studyDate();
    getPreparationWorkspace(user.id,today,today).then(v => { if (active) { setCatalog(v); setCatalogError(''); } })
      .catch(e => { if (active) setCatalogError(e.message); });
    return () => { active = false; };
  }, [mode, user?.id]);
  useEffect(() => {
    function resize() {
      setGeometry(g => ({ ...g, x: g.x === null ? null : clamp(g.x,0,window.innerWidth - (panel.current?.offsetWidth || 60)),
        y: g.y === null ? null : clamp(g.y,0,window.innerHeight - (panel.current?.offsetHeight || 60)) }));
    }
    window.addEventListener('resize',resize);
    return () => window.removeEventListener('resize',resize);
  }, []);
  function save(g) { setGeometry(g); try { localStorage.setItem(key,JSON.stringify(g)); } catch { /* optional */ } }
  function begin(e, kind) {
    if (e.button !== 0) return;
    const rect = panel.current.getBoundingClientRect();
    gesture.current = { kind, px: e.clientX, py: e.clientY, x: rect.left, y: rect.top, size: geometry.size };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'size') setGeometry(v => ({ ...v, size: clamp(g.size + e.clientX - g.px,130,320) }));
    else setGeometry(v => ({ ...v, x: clamp(g.x + e.clientX - g.px,0,window.innerWidth - panel.current.offsetWidth),
      y: clamp(g.y + e.clientY - g.py,0,window.innerHeight - panel.current.offsetHeight) }));
  }
  function end() { if (gesture.current) { gesture.current = null; save(geometry); } }
  function keyboard(e, kind) {
    const delta = { ArrowLeft: [-12,0], ArrowRight: [12,0], ArrowUp: [0,-12], ArrowDown: [0,12] }[e.key];
    if (!delta) return;
    e.preventDefault();
    const r = panel.current.getBoundingClientRect();
    save(kind === 'size' ? { ...geometry, size: clamp(geometry.size + delta[0] + delta[1],130,320) } :
      { ...geometry, x: clamp(r.left + delta[0],0,window.innerWidth-r.width),
        y: clamp(r.top + delta[1],0,window.innerHeight-r.height) });
  }
  if (mode === 'hidden') return null;
  if (mode === 'minimized') return <button className="crow-timer-min" onClick={() => setMode('expanded')}
    aria-label="Open study timer"><Timer size={20}/>{session && <span>{formatDuration(elapsed)}</span>}</button>;
  const subjects = catalog?.subjects || [];
  const subject = session?.subjectId || draft.subjectId || '';
  const topics = (catalog?.topics || []).filter(t => t.subjectId === subject);
  const tasks = (catalog?.tasks || []).filter(t => t.subjectSlug === subjects.find(s => s.id === subject)?.slug);
  const set = (name,value) => setDraft(d => ({ ...d, [name]: value, ...(name === 'subjectId' ? { topicId:'',taskId:'' } : {}) }));
  const pos = geometry.x === null ? {} : { left: geometry.x, top: geometry.y, right: 'auto', bottom: 'auto' };
  return <aside ref={panel} className={'crow-timer ' + (mode === 'expanded' ? 'expanded' : '')} style={pos}
    aria-label="Study timer">
    <div className="crow-timer-bar">
      <button type="button" className="crow-timer-handle" aria-label="Move timer with arrow keys"
        onPointerDown={e => begin(e,'move')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
        onKeyDown={e => keyboard(e,'move')}><Move size={15}/> Study timer</button>
      <button type="button" aria-label={mode === 'expanded' ? 'Compact timer' : 'Expand timer'}
        onClick={() => setMode(mode === 'expanded' ? 'compact' : 'expanded')}><Maximize2 size={15}/></button>
      <button type="button" aria-label="Minimize timer" onClick={() => setMode('minimized')}><Minimize2 size={15}/></button>
      <button type="button" aria-label="Hide timer" onClick={() => setMode('hidden')}>×</button>
    </div>
    <div className="crow-timer-face" style={{ width: geometry.size, height: geometry.size }}
      aria-label={'Elapsed ' + formatDuration(elapsed)}>
      <span>{formatDuration(elapsed)}</span><small>{session?.state || 'Ready'}</small>
    </div>
    {mode === 'expanded' && !session && <div className="space-y-2">
      {draft.roomId&&<p className="text-xs">Linked to live room. <button className="underline" onClick={()=>setDraft(d=>({...d,roomId:null}))}>Remove link</button></p>}
      <Select label="Subject" id="timer-subject" value={subject} onChange={e => set('subjectId',e.target.value)}
        options={[{ value:'',label:'Choose subject' },...subjects.map(s => ({ value:s.id,label:s.name }))]}/>
      <Select label="Topic (optional)" id="timer-topic" value={draft.topicId || ''} onChange={e => set('topicId',e.target.value)}
        options={[{ value:'',label:'None' },...topics.map(t => ({ value:t.id,label:t.title }))]}/>
      <Select label="Today's task (optional)" id="timer-task" value={draft.taskId || ''} onChange={e => set('taskId',e.target.value)}
        options={[{ value:'',label:'None' },...(draft.taskId && !tasks.some(t => t.id === draft.taskId)
          ? [{ value:draft.taskId,label:'Selected calendar task' }] : []),...tasks.map(t => ({ value:t.id,label:t.title }))]}/>
      <Select label="Document (optional)" id="timer-doc" value={draft.documentId || ''} onChange={e => set('documentId',e.target.value)}
        options={[{ value:'',label:'None' },...(snapshot?.documents || []).map(d => ({ value:d.id,label:d.title }))]}/>
    </div>}
    {(error || catalogError) && <p role="alert" className="text-xs text-[var(--crow-error)]">{error || catalogError}</p>}
    <div className="flex justify-center gap-2">
      {!session && <Button size="sm" disabled={busy || !snapshot || !subject}
        onClick={() => transition('start',{ ...draft, subjectId:subject })}><Play size={14}/> Start</Button>}
      {session?.state === 'running' && <Button size="sm" disabled={busy} onClick={() => transition('pause')}><Pause size={14}/> Pause</Button>}
      {session?.state === 'paused' && <Button size="sm" disabled={busy} onClick={() => transition('resume')}><Play size={14}/> Resume</Button>}
      {session && <Button size="sm" variant="secondary" disabled={busy} onClick={() => transition('save')}><Square size={14}/> Save</Button>}
    </div>
    <button className="crow-timer-resize" type="button" aria-label="Resize timer with arrow keys"
      onPointerDown={e => begin(e,'size')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onKeyDown={e => keyboard(e,'size')}>↘</button>
  </aside>;
}
