import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { academy } from '../../lib/academy/service';
import { useAuth } from '../../context/AuthContext';
import { assessments as api, remainingSeconds, formatClock } from '../../lib/learning/service';
import { TaxonomySelect, useLoad, dateTime } from './HourlyPages';
import './learning.css';

const kinds=['mock','pyq','subject','topic','sectional','daily','mentor','classroom'];
export function AssessmentPage() {
  const {hasRole}=useAuth(),nav=useNavigate(),{data,error}=useLoad(()=>Promise.all([api.list(),api.history()]),[]);
  const [err,setErr]=useState(''),[ranks,setRanks]=useState(null);
  async function start(id){try{const a=await api.start(id);nav('/attempts/'+a);}catch(e){setErr(e.message);}}
  return <main className="learn-page"><header><h1>Assessments</h1>{hasRole('individual_creator')&&<Link to="/assessments/new">Create assessment</Link>}</header>
    <p>Practice with original questions and scheduled examinations.</p>
    {(err||error)&&<p role="alert">{err||error}</p>}
    <div className="learn-grid">{data?.[0].map(t=><article className="learn-card" key={t.id}><small>{t.kind} · {t.exam} · {t.subject}</small>
      <h2>{t.title}</h2><p>{t.description}</p><p>{t.questionCount} questions · {t.durationMinutes} min · {t.status}</p>
      {t.opensAt&&<p>Opens {dateTime(t.opensAt)}</p>}
      {t.status==='published'&&<button onClick={()=>start(t.id)}>Start or resume</button>}
      {t.status==='draft'&&<button onClick={async()=>{try{await api.publish(t.id);location.reload();}catch(e){setErr(e.message);}}}>Publish</button>}
      {t.ranked&&t.status==='published'&&!t.sessionId&&<button onClick={async()=>{try{setRanks(await api.ranking(t.id));}catch(e){setErr(e.message);}}}>Rankings</button>}
    </article>)}</div>
    {ranks&&<section><h2>Rankings</h2>{ranks.map((r,i)=><p key={i}>Rank {r.rank} · {r.score} marks {r.isMe?'· You':''}</p>)}</section>}
    <section><h2>Attempt history</h2>{data?.[1].map(a=><p key={a.id}><Link to={'/attempts/'+a.id}>{a.title}</Link> · {dateTime(a.startedAt)} · {a.submittedAt?'Score '+a.score:'In progress'}</p>)}</section>
  </main>;
}
export function NewAssessmentPage() {
  const {hasRole}=useAuth(),nav=useNavigate();
  const [params]=useSearchParams(),courseId=params.get('courseId'),batchId=params.get('batchId');
  const {data:bank,reload,error:loadError}=useLoad(()=>api.questions(),[]);
  const [q,setQ]=useState({exam:'',subject:'',topic:'',language:'en',difficulty:'introductory',kind:'single',prompt:'',options:'',answer:'',explanation:''});
  const [test,setTest]=useState({title:'',description:'',exam:'',subject:'',kind:'daily',durationMinutes:15,marks:1,negativeMarks:0,attemptLimit:1,
    opensAt:'',closesAt:'',ranked:false,randomOrder:false,sessionId:'',sectionRules:''});
  const [items,setItems]=useState([]),[selected,setSelected]=useState(''),[section,setSection]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const changeQ=(k,v)=>setQ(x=>({...x,[k]:v})),changeT=(k,v)=>setTest(x=>({...x,[k]:v}));
  async function addQuestion(e){e.preventDefault();setBusy(true);setError('');try{
    const answer=q.kind==='numeric'?Number(q.answer):q.answer.split(',').map(x=>Number(x.trim()));
    await api.question({...q,sourceType:'original',options:q.kind==='numeric'?[]:q.options.split('\n').map(x=>x.trim()).filter(Boolean),answer});
    setQ(x=>({...x,prompt:'',options:'',answer:'',explanation:''}));reload();
  }catch(e){setError(e.message);}finally{setBusy(false);}}
  async function create(e){e.preventDefault();setBusy(true);setError('');try{
    const payload={...test,opensAt:test.opensAt?new Date(test.opensAt).toISOString():null,
      closesAt:test.closesAt?new Date(test.closesAt).toISOString():null,sessionId:test.sessionId||null,
      sectionRules:test.sectionRules?JSON.parse(test.sectionRules):{},items};
    const id=courseId?await academy.assessment({...payload,courseId,batchId}):await api.create(payload);
    await api.publish(id);nav('/assessments');
  }catch(e){setError(e.message);}finally{setBusy(false);}}
  if(!courseId&&!hasRole('individual_creator'))return <p>Creator access required.</p>;
  return <main className="learn-page"><h1>Assessment authoring</h1><p>Questions are original practice. Official PYQs require independent source verification.</p>
    {(error||loadError)&&<p role="alert">{error||loadError}</p>}
    <details open><summary>Question bank</summary><form className="learn-form" onSubmit={addQuestion}>
      {['exam','subject','language'].map(k=><TaxonomySelect key={k} name={k} value={q[k]} onChange={v=>changeQ(k,v)}/>)}
      {['topic','prompt','explanation'].map(k=><label key={k}>{k}<textarea required value={q[k]} onChange={e=>changeQ(k,e.target.value)}/></label>)}
      <label>Difficulty<select value={q.difficulty} onChange={e=>changeQ('difficulty',e.target.value)}>{['introductory','intermediate','advanced'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Question type<select value={q.kind} onChange={e=>changeQ('kind',e.target.value)}>{['single','multiple','numeric'].map(x=><option key={x}>{x}</option>)}</select></label>
      {q.kind!=='numeric'&&<label>Options, one per line<textarea required value={q.options} onChange={e=>changeQ('options',e.target.value)}/></label>}
      <label>{q.kind==='numeric'?'Numeric answer':'Correct option indexes, starting at 0'}<input required value={q.answer} onChange={e=>changeQ('answer',e.target.value)}/></label>
      <button disabled={busy}>Save question</button></form></details>
    <form className="learn-form" onSubmit={create}><h2>Publish assessment</h2>
      {['title','description'].map(k=><label key={k}>{k}<input required={k==='title'} value={test[k]} onChange={e=>changeT(k,e.target.value)}/></label>)}
      {['exam','subject'].map(k=><TaxonomySelect key={k} name={k} value={test[k]} onChange={v=>changeT(k,v)}/>)}
      <label>Type<select value={test.kind} onChange={e=>changeT('kind',e.target.value)}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
      {['durationMinutes','marks','negativeMarks','attemptLimit'].map(k=><label key={k}>{k}<input required type="number" min={k==='negativeMarks'?0:1} step={k.toLowerCase().includes('marks')?'0.01':'1'} value={test[k]} onChange={e=>changeT(k,e.target.value)}/></label>)}
      {['opensAt','closesAt'].map(k=><label key={k}>{k}<input type="datetime-local" value={test[k]} onChange={e=>changeT(k,e.target.value)}/></label>)}
      <label>Classroom session ID (optional)<input value={test.sessionId} onChange={e=>changeT('sessionId',e.target.value)}/></label>
      <label>Section marking rules (optional JSON)<textarea placeholder={'{"Section A":{"marks":2,"negativeMarks":0.5}}'} value={test.sectionRules} onChange={e=>changeT('sectionRules',e.target.value)}/></label>
      {['ranked','randomOrder'].map(k=><label key={k}><input type="checkbox" checked={test[k]} onChange={e=>changeT(k,e.target.checked)}/> {k}</label>)}
      <label>Question<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose question</option>
        {bank?.map(x=><option key={x.id} value={x.id}>{x.prompt.slice(0,80)}</option>)}</select></label>
      <label>Section name<input value={section} onChange={e=>setSection(e.target.value)}/></label>
      <button type="button" disabled={!selected||items.some(x=>x.id===selected)} onClick={()=>{setItems(x=>[...x,{id:selected,section}]);setSelected('');}}>Add question</button>
      <ol>{items.map(x=><li key={x.id}>{bank?.find(q=>q.id===x.id)?.prompt} · {x.section}
        <button type="button" onClick={()=>setItems(a=>a.filter(y=>y.id!==x.id))}>Remove</button></li>)}</ol>
      <button disabled={busy||!items.length}>Publish assessment</button>
    </form>
  </main>;
}
export function AttemptPage() {
  const {id}=useParams(),[attempt,setAttempt]=useState(null),[index,setIndex]=useState(0),[seconds,setSeconds]=useState(0),[error,setError]=useState('');
  const queue=useRef(Promise.resolve()),clock=useRef(null),submitted=useRef(false),alive=useRef(true);
  function accept(a){if(!alive.current)return;setAttempt(a);if(a.submittedAt)submitted.current=true;
    clock.current={expires:a.expiresAt,server:a.serverNow,at:Date.now()};setSeconds(remainingSeconds(a.expiresAt,a.serverNow));}
  useEffect(()=>{alive.current=true;submitted.current=false;api.attempt(id).then(accept).catch(e=>setError(e.message));
    return()=>{alive.current=false;};},[id]);
  function submit(){if(submitted.current)return;submitted.current=true;
    queue.current=queue.current.catch(()=>{}).then(()=>api.attempt(id,'submit')).then(accept).catch(e=>{submitted.current=false;setError(e.message);});}
  useEffect(()=>{const t=setInterval(()=>{if(!clock.current||submitted.current)return;const c=clock.current;
    const n=remainingSeconds(c.expires,c.server,Date.now()-c.at);setSeconds(n);if(n===0)submit();},500);return()=>clearInterval(t);},[id]);
  function save(q,response,review){
    setAttempt(a=>({...a,questions:a.questions.map(x=>x.id===q.id?{...x,response,review}:x)}));
    queue.current=queue.current.catch(()=>{}).then(()=>api.attempt(id,'answer',{questionId:q.id,response,review}))
      .then(a=>{if(a.submittedAt)accept(a);}).catch(e=>{setError('Answer not saved: '+e.message);throw e;});
    queue.current.catch(()=>{});
  }
  if(!attempt)return <p role="status">{error||'Loading attempt…'}</p>;
  if(attempt.result){const r=attempt.result;return <main className="learn-page"><h1>Assessment result</h1>
    <p>Score {r.score} · {r.correct} correct · {r.incorrect} incorrect · {r.unanswered} unanswered · {r.accuracy}% accuracy · {r.seconds}s</p>
    {r.performance?.map((p,i)=><p key={i}>{p.subject} · {p.topic} · {p.correct}/{p.total}</p>)}
    {r.details?.map(d=><article className="learn-card" key={d.id}><strong>{d.correct===null?'Unanswered':d.correct?'Correct':'Incorrect'}</strong>
      <p>Answer {JSON.stringify(d.answer)}</p><p>{d.explanation}</p></article>)}
    <Link to="/assessments">Back to assessments</Link></main>;}
  const q=attempt.questions[index];if(!q)return <p>Question unavailable.</p>;
  const choose=i=>{let a=Array.isArray(q.response)?q.response:[];
    a=q.kind==='single'?[i]:a.includes(i)?a.filter(x=>x!==i):[...a,i];save(q,a,q.review);};
  return <main className="learn-page"><header><h1>Assessment</h1><strong aria-live="off">{formatClock(seconds)}</strong></header>
    {error&&<p role="alert">{error}</p>}
    <nav className="question-palette">{attempt.questions.map((x,i)=><button key={x.id} aria-current={i===index?'step':undefined}
      data-state={x.review?'review':x.response!=null&&JSON.stringify(x.response)!=='[]'?'answered':'blank'} onClick={()=>setIndex(i)}>{i+1}</button>)}</nav>
    <article className="learn-card"><small>{q.section} · Question {index+1}</small><h2>{q.prompt}</h2>
      {q.kind==='numeric'?<NumericAnswer key={q.id} value={q.response} onSave={v=>save(q,v,q.review)}/>:
        q.options.map((o,i)=><label className="answer-option" key={i}><input type={q.kind==='single'?'radio':'checkbox'}
          checked={Array.isArray(q.response)&&q.response.includes(i)} onChange={()=>choose(i)}/> {o}</label>)}
      <nav><button onClick={()=>save(q,null,q.review)}>Clear</button><button onClick={()=>save(q,q.response,!q.review)}>{q.review?'Unmark review':'Mark for review'}</button>
        <button disabled={index===0} onClick={()=>setIndex(i=>i-1)}>Previous</button>
        <button disabled={index===attempt.questions.length-1} onClick={()=>setIndex(i=>i+1)}>Next</button></nav>
    </article><button onClick={submit}>Submit assessment</button>
  </main>;
}
function NumericAnswer({value,onSave}) {
  const [v,setV]=useState(value??'');return <label>Numeric answer<input type="number" step="any" value={v} onChange={e=>setV(e.target.value)}
    onBlur={()=>{if(v==='')onSave(null);else if(Number.isFinite(Number(v)))onSave(Number(v));}}/></label>;
}
