import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { EXAMS, SUBJECTS, LANGUAGES } from '../../config/taxonomy';
import { CATEGORIES, listBriefings, saveDraft, briefingAction, uploadBriefing, impact, publicImpact, moderationReports, moderate, verifyNotice } from '../../lib/briefings/service';
const blank={title:'',description:'',category:'concept',exam:'',subject:'',topic:'',language:'en',sourceUrl:'',sourceDate:'',deadline:'',captionsText:''};
export function CreatorBriefings() {
  const {user}=useAuth();
  const [items,setItems]=useState([]),[form,setForm]=useState(blank),[id,setId]=useState(null),
    [file,setFile]=useState(null),[preview,setPreview]=useState(''),[progress,setProgress]=useState(null),
    [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const refresh=()=>listBriefings(user,{own:true}).then(setItems).catch(e=>setMessage(e.message));
  useEffect(()=>{refresh();},[user]);
  useEffect(()=>{if(!items.some(b=>b.status==='processing'))return;const t=setInterval(refresh,10000);return ()=>clearInterval(t);},[items,user]);
  useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return ()=>URL.revokeObjectURL(url);},[file]);
  const field=(k,value)=>setForm(f=>({...f,[k]:value}));
  async function run(fn){
    setBusy(true);setMessage('');
    try{await fn();await refresh();}catch(e){setMessage(e.message);}finally{setBusy(false);setProgress(null);}
  }
  async function submit(e){
    e.preventDefault();await run(async()=>{
      const key=await saveDraft(user,form,id);setId(key);
      if(file){setProgress(0);await uploadBriefing(user,key,file,setProgress);setFile(null);setMessage('Upload received. Processing must finish before publishing.');}
      else setMessage('Draft saved.');
      setId(null);setForm(blank);
    });
  }
  const edit=b=>{setId(b.id);setForm({...blank,...b});setFile(null);setMessage('Editing briefing.');};
  const act=(b,a)=>run(async()=>{await briefingAction(user,b.id,a);setMessage('Briefing updated.');});
  return <section className="space-y-4 border-t border-[var(--crow-border)] pt-5" aria-label="Creator briefing publishing">
    <h2 className="text-lg font-bold">Daily Briefing publishing</h2>
    <form onSubmit={submit} className="briefing-form">
      <label>Title<input required minLength={3} maxLength={140} value={form.title} onChange={e=>field('title',e.target.value)}/></label>
      <label>Description<textarea maxLength={3000} value={form.description} onChange={e=>field('description',e.target.value)}/></label>
      <label>Category<select value={form.category} onChange={e=>field('category',e.target.value)}>{CATEGORIES.map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>
      <label>Examination<select required value={form.exam} onChange={e=>field('exam',e.target.value)}><option value="">Choose exam</option>{EXAMS.map(x=><option key={x.slug} value={x.slug}>{x.name}</option>)}</select></label>
      <label>Subject<select required value={form.subject} onChange={e=>field('subject',e.target.value)}><option value="">Choose subject</option>{SUBJECTS.map(x=><option key={x.slug} value={x.slug}>{x.name}</option>)}</select></label>
      <label>Topic<input required maxLength={160} value={form.topic} onChange={e=>field('topic',e.target.value)}/></label>
      <label>Language<select value={form.language} onChange={e=>field('language',e.target.value)}>{LANGUAGES.map(x=><option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
      <label>Official source URL<input type="url" pattern="https://.+" value={form.sourceUrl||''} onChange={e=>field('sourceUrl',e.target.value)}/></label>
      <label>Source publication date<input type="date" value={form.sourceDate||''} onChange={e=>field('sourceDate',e.target.value)}/></label>
      <label>Relevant deadline<input type="date" value={form.deadline||''} onChange={e=>field('deadline',e.target.value)}/></label>
      <label>Captions in WebVTT format (optional)<textarea maxLength={30000} value={form.captionsText||''} onChange={e=>field('captionsText',e.target.value)}/></label>
      <label>Portrait video, up to 120 seconds and 100 MB<input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
      {preview&&<video src={preview} controls playsInline className="briefing-preview"/>}
      {progress!==null&&<progress max="100" value={progress}/>}
      <div className="flex gap-3"><button disabled={busy} type="submit">Save{file?' and upload':' draft'}</button>
        {id&&<button type="button" onClick={()=>{setId(null);setForm(blank);setFile(null);}}>Cancel editing</button>}</div>
    </form>
    {message&&<p role="status">{message}</p>}
    <h3 className="font-semibold">My briefing content</h3>
    {items.map(b=><div key={b.id} className="briefing-manage-row">
      <span>{b.title} · {b.status}</span>
      {['draft','ready','published'].includes(b.status)&&<button onClick={()=>edit(b)}>Edit</button>}
      {b.status==='ready'&&<button disabled={busy} onClick={()=>act(b,'publish')}>Publish</button>}
      {b.status==='ready'&&<Link to={'/briefings/'+b.id+'?preview=1'}>Preview processed video</Link>}
      {['processing','rejected'].includes(b.status)&&<button disabled={busy} onClick={()=>act(b,'reset')}>Reset upload</button>}
      {b.status!=='removed'&&<button disabled={busy} onClick={()=>act(b,'remove')}>Remove</button>}
      {b.status==='published'&&<Link to={'/briefings/'+b.id}>View</Link>}
    </div>)}
  </section>;
}
export function ImpactPanel() {
  const {user}=useAuth(),[data,setData]=useState(null),[error,setError]=useState('');
  useEffect(()=>{impact(user).then(setData).catch(e=>setError(e.message));},[user]);
  return <section><h2 className="text-lg font-bold">CROW Impact</h2>
    <p className="text-sm">Educational contributions from published briefings. Personal study analytics remain separate.</p>
    {error&&<p role="alert">{error}</p>}
    {data&&<dl className="grid grid-cols-2 gap-4 my-4">{[['published','Published briefings'],['concepts','Distinct subject topics'],
      ['learners','Unique learners meaningfully reached'],['savers','Unique learners saving content'],
      ['helpful','Helpful responses'],['followers','Followers']].map(([k,n])=><div key={k}><dt>{n}</dt><dd className="font-bold">{data[k]}</dd></div>)}</dl>}
  </section>;
}
export function PublicBriefings({handle}) {
  const {user}=useAuth(),[data,setData]=useState(null);
  useEffect(()=>{let active=true;Promise.all([publicImpact(user,handle),listBriefings(user,{handle})])
    .then(([metrics,items])=>{if(active)setData({metrics,items});}).catch(()=>{});
    return ()=>{active=false;};},[user,handle]);
  if(!data?.metrics?.published)return null;
  return <section className="space-y-2"><h2 className="font-bold">CROW Impact</h2>
    <p>{data.metrics.published} published briefings · {data.metrics.concepts} distinct topics</p>
    <ul>{data.items.map(b=><li key={b.id}><Link className="underline" to={'/briefings/'+b.id}>{b.title}</Link></li>)}</ul>
  </section>;
}
export function ModerationPage() {
  const {user}=useAuth(),[reports,setReports]=useState([]),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const load=()=>moderationReports(user).then(setReports).catch(e=>setError(e.message));
  useEffect(()=>{load();},[user]);
  return <section><h1>Briefing moderation</h1>{error&&<p role="alert">{error}</p>}
    <form onSubmit={async e=>{e.preventDefault();try{
      await verifyNotice(user,notice);setNotice('');setError('');
    }catch(err){setError(err.message);}}}>
      <label>Reviewed official notice ID<input required value={notice} onChange={e=>setNotice(e.target.value)}/></label>
      <button type="submit">Verify source and mark official</button>
    </form>
    {reports.map(r=><article key={r.id}><h2>{r.title}</h2><p>{r.reason} · {r.details}</p>
      {['dismissed','resolved','remove'].map(d=><button key={d} onClick={async()=>{try{await moderate(user,r.id,d);await load();}catch(e){setError(e.message);}}}>{d}</button>)}
    </article>)}</section>;
}
