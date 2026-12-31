import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { EXAMS, SUBJECTS, LANGUAGES, getExamBySlug, getSubjectBySlug } from '../../config/taxonomy';
import { learning } from '../../lib/learning/service';
import { getStudySnapshot } from '../../lib/study/service';
import { studyDate } from '../../lib/studyDate';
import { market } from '../../lib/marketplace/service';
import { rpc } from '../../lib/database';
import './learning.css';

export function useLoad(load, deps=[]) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[version,setVersion]=useState(0);
  const reload=useCallback(()=>setVersion(v=>v+1),[]);
  useEffect(()=>{let active=true;setError('');
    Promise.resolve().then(load).then(x=>{if(active)setData(x);}).catch(e=>{if(active)setError(e.message);});
    return()=>{active=false;};
  },[...deps,version]);
  return {data,error,reload};
}
export const dateTime=v=>v?new Date(v).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'';
export const money=v=>Number(v)===0?'Free':'₹'+Number(v).toLocaleString('en-IN');
export function TaxonomySelect({name,value,onChange,required=true}) {
  const options=name==='exam'?EXAMS.map(x=>[x.slug,x.name]):name==='subject'?SUBJECTS.map(x=>[x.slug,x.name]):LANGUAGES.map(x=>[x.code,x.name]);
  return <label>{name}<select required={required} value={value} onChange={e=>onChange(e.target.value)}>
    <option value="">Choose {name}</option>{options.map(([v,n])=><option key={v} value={v}>{n}</option>)}
  </select></label>;
}
function SessionCard({s}) {
  return <article className="learn-card"><small>{getExamBySlug(s.exam)?.name} · {getSubjectBySlug(s.subject)?.name}</small>
    <h3><Link to={'/hourly-learning/'+s.id}>{s.title}</Link></h3><p>{s.topic} · {s.difficulty} · {s.language}</p>
    <p>{dateTime(s.startsAt)} · {s.durationMinutes} min</p><strong>{money(s.priceInr)}</strong> · {s.seats}/{s.capacity} booked
    <p>{s.handle&&<Link to={'/creators/'+s.handle}>Mentor profile</Link>} {s.booking&&' · '+s.booking}</p>
  </article>;
}
export function HourlyDiscovery() {
  const {data,error}=useLoad(()=>learning.list(),[]);
  return <section className="learn-section"><header><h2>Hourly Learning</h2><Link to="/hourly-learning">Explore sessions</Link></header>
    {error&&<p role="alert">{error}</p>}<div className="learn-grid">{data?.filter(s=>s.status==='open').slice(0,3).map(s=><SessionCard key={s.id} s={s}/>)}</div>
    {data?.length===0&&<p>No sessions scheduled yet.</p>}</section>;
}
export function LearningConnections({handle,upcoming=false,day}) {
  const {data,error}=useLoad(()=>learning.list(null,upcoming||Boolean(day)),[upcoming,day]);
  const rows=(data||[]).filter(s=>day?studyDate(new Date(s.startsAt))===day&&(s.booking==='confirmed'):
    handle?s.handle===handle:upcoming?s.booking==='confirmed'&&Date.parse(s.startsAt)>Date.now():true).slice(0,5);
  return <section className="learn-section"><h2>{day?'Scheduled learning':handle?'Mentor sessions':upcoming?'Upcoming learning':'Learning & assessments'}</h2>
    {rows.map(s=><p key={s.id}><Link to={'/hourly-learning/'+s.id}>{s.title}</Link> · {dateTime(s.startsAt)}</p>)}
    {error&&<p role="alert">{error}</p>}
    <Link to="/hourly-learning">Explore Hourly Learning</Link> · <Link to="/assessments">Assessments and results</Link>
  </section>;
}
export function HourlyPage() {
  const {hasRole}=useAuth(), [exam,setExam]=useState(''),[subject,setSubject]=useState(''),[language,setLanguage]=useState(''),[topic,setTopic]=useState('');
  const [mine,setMine]=useState(false), {data,error}=useLoad(()=>learning.list(null,mine),[mine]);
  const rows=(data||[]).filter(s=>(!exam||s.exam===exam)&&(!subject||s.subject===subject)&&(!language||s.language===language)&&
    (!topic||s.topic.toLowerCase().includes(topic.toLowerCase())));
  return <main className="learn-page"><header><h1>Hourly Learning</h1>
    {hasRole('individual_creator')&&<Link to="/hourly-learning/new">Create session</Link>}</header>
    <p>Learn directly with mentors in individual and small-group sessions.</p>
    <nav><button onClick={()=>setMine(false)} aria-pressed={!mine}>Discover</button><button onClick={()=>setMine(true)} aria-pressed={mine}>My bookings & sessions</button>
      <Link to="/assessments">Assessments</Link></nav>
    <div className="learn-form">{[['exam',exam,setExam],['subject',subject,setSubject],['language',language,setLanguage]].map(([n,v,set])=>
      <TaxonomySelect key={n} name={n} value={v} onChange={set} required={false}/>)}
      <label>Topic<input value={topic} onChange={e=>setTopic(e.target.value)}/></label></div>
    {error&&<p role="alert">{error}</p>}<div className="learn-grid">{rows.map(s=><SessionCard key={s.id} s={s}/>)}</div>
    {data&&rows.length===0&&<p>No matching sessions.</p>}</main>;
}
export function NewHourlyPage() {
  const {hasRole,user}=useAuth(),navigate=useNavigate();
  const {data:study}=useLoad(()=>getStudySnapshot(user.id),[user.id]);
  const [documents,setDocuments]=useState([]);
  const [form,setForm]=useState({title:'',description:'',exam:'',subject:'',topic:'',language:'en',objectives:'',difficulty:'introductory',
    prerequisites:'',format:'group',startsAt:'',durationMinutes:60,priceInr:0,capacity:3,materialUrl:''});
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const set=(k,v)=>setForm(f=>({...f,[k]:v,...(k==='format'&&v==='individual'?{capacity:1}:{})}));
  async function submit(e){e.preventDefault();setBusy(true);setError('');try{
    const {materialUrl,...rest}=form;
    const id=await learning.create({...rest,documentIds:documents,startsAt:new Date(form.startsAt).toISOString(),
      materials:materialUrl?[{title:'Study material',url:materialUrl}]:[]});
    navigate('/hourly-learning/'+id);
  }catch(e){setError(e.message);}finally{setBusy(false);}}
  if(!hasRole('individual_creator'))return <p>Creator access required. <Link to="/creator/onboarding">Activate Creator Space</Link></p>;
  return <main className="learn-page"><h1>Create a learning session</h1><form className="learn-form" onSubmit={submit}>
    {['title','description','topic','objectives','prerequisites'].map(k=><label key={k}>{k}
      <input required={k!=='prerequisites'} value={form[k]} onChange={e=>set(k,e.target.value)}/></label>)}
    {['exam','subject','language'].map(k=><TaxonomySelect key={k} name={k} value={form[k]} onChange={v=>set(k,v)}/>)}
    {[['difficulty',['introductory','intermediate','advanced']],['format',['individual','group']]].map(([k,options])=><label key={k}>{k}
      <select value={form[k]} onChange={e=>set(k,e.target.value)}>{options.map(o=><option key={o}>{o}</option>)}</select></label>)}
    <label>Start time<input required type="datetime-local" value={form.startsAt} onChange={e=>set('startsAt',e.target.value)}/></label>
    {[['durationMinutes',15,240],['priceInr',0,99999999],['capacity',1,50]].map(([k,min,max])=><label key={k}>{k}
      <input required type="number" min={min} max={max} step={k==='priceInr'?'0.01':'1'} value={form[k]} onChange={e=>set(k,e.target.value)}/></label>)}
    <label>Explicitly shared HTTPS material link (optional)<input type="url" value={form.materialUrl} onChange={e=>set('materialUrl',e.target.value)}/></label>
    <fieldset><legend>Share private PDFs with confirmed classroom members</legend>
      {study?.documents?.length?study.documents.map(d=><label key={d.id}><input type="checkbox" checked={documents.includes(d.id)}
        disabled={!documents.includes(d.id)&&documents.length>=5} onChange={e=>setDocuments(a=>e.target.checked?[...a,d.id]:a.filter(x=>x!==d.id))}/> {d.title}</label>):
        <p>No private PDFs available. Upload one in Study Workspace first.</p>}
    </fieldset>
    <p>Paid sessions create a test-pending booking. No payment is collected and classroom access is not granted.</p>
    {error&&<p role="alert">{error}</p>}<button disabled={busy}>Create session</button>
  </form></main>;
}
export function HourlyDetailPage() {
  const {id}=useParams(), {user}=useAuth(), {data,error,reload}=useLoad(()=>learning.list(id),[id]);
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[rating,setRating]=useState(5),[feedback,setFeedback]=useState('');
  const s=data?.[0];
  const [offer,setOffer]=useState(null);
  const [access,setAccess]=useState(false);
  useEffect(()=>{let active=true;if(s&&Number(s.priceInr)>0){market.link('session',id).then(x=>{if(active)setOffer(x);}).catch(()=>{});
    rpc('crow_class_access',{p_id:id}).then(()=>{if(active)setAccess(true);}).catch(()=>{});}
    return()=>{active=false;};},[id,s?.priceInr]);
  async function run(fn){setBusy(true);setMessage('');try{const r=await fn();setMessage(typeof r==='string'?r:'Saved.');reload();}
    catch(e){setMessage(e.message);}finally{setBusy(false);}}
  if(error)return <p role="alert">{error}</p>;
  if(!data)return <p>Loading session…</p>;
  if(!s)return <p>Session unavailable.</p>;
  const owner=s.teacherId===user.id;
  return <main className="learn-page"><Link to="/hourly-learning">← All sessions</Link><h1>{s.title}</h1><p>{s.description}</p>
    <p>{s.exam} · {s.subject} · {s.topic} · {s.language}</p><p>{dateTime(s.startsAt)} · {s.durationMinutes} min · {money(s.priceInr)}</p>
    <p>{s.seats}/{s.capacity} booked · {s.format} · {s.difficulty}</p><p>Objectives {s.objectives}</p><p>Prerequisites {s.prerequisites||'None specified'}</p>
    {s.handle&&<Link to={'/creators/'+s.handle}>View mentor profile</Link>}
    {s.materials?.map((m,i)=><p key={i}><a href={m.url} target="_blank" rel="noreferrer">{m.title||'Study material'}</a></p>)}
    {owner?<><Link to={'/classrooms/'+id}>Open classroom</Link><button disabled={busy} onClick={()=>run(()=>learning.cancel(id))}>Cancel session</button></>:
      s.booking==='confirmed'||s.booking==='test_pending'?<>
        <p>Booking {s.booking}</p>{s.booking==='confirmed'&&<Link to={'/classrooms/'+id}>Open classroom</Link>}
        <button disabled={busy} onClick={()=>run(()=>learning.book(id,true))}>Cancel booking</button>
      </>:Number(s.priceInr)>0?(access?<Link to={'/classrooms/'+id}>Open classroom</Link>:offer?<Link to={'/market/offers/'+offer}>View test checkout</Link>:<p>Paid checkout is unavailable until a marketplace listing is published.</p>):
      <button disabled={busy||s.status!=='open'} onClick={()=>run(()=>learning.book(id))}>Book free session</button>}
    {!owner&&s.booking==='confirmed'&&s.classroomState==='ended'&&<form onSubmit={e=>{e.preventDefault();run(()=>learning.feedback(id,rating,feedback));}}>
      <label>Rating<input type="number" min="1" max="5" value={rating} onChange={e=>setRating(Number(e.target.value))}/></label>
      <label>Feedback<input value={feedback} onChange={e=>setFeedback(e.target.value)}/></label><button>Send feedback</button></form>}
    {(message||error)&&<p role="status">{message||error}</p>}</main>;
}
export function LearningImpact() {
  const {data,error}=useLoad(()=>learning.impact(),[]);
  return <section className="learn-section"><h2>Teaching contributions</h2>
    {error?<p role="alert">{error}</p>:<p>{data?.sessions??'—'} completed sessions · {data?.learners??'—'} distinct learners · {data?.teachingMinutes??'—'} teaching minutes</p>}
    <p>Teaching time is separate from personal preparation.</p><Link to="/hourly-learning">Manage Hourly Learning</Link></section>;
}
