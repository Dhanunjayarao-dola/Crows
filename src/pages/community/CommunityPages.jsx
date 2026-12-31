import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { EXAMS, SUBJECTS, LANGUAGES } from '../../config/taxonomy';
import { community, searchCommunity, uploadCommunityPdf, removeUnlinkedPdf, communityPdf,
  reviewDocument, SEARCH_CATEGORIES } from '../../lib/community/service';
import { query, rpc } from '../../lib/database';
import { supabase } from '../../lib/supabase';
import './community.css';
import { MathText } from './MathText';

const values = e => Object.fromEntries(new FormData(e.currentTarget));
const dateLabel = value => value ? new Date(value.length === 10 ? value + 'T12:00:00' : value).toLocaleDateString('en-IN') : '—';
function useLoad(load, key) {
  const [data, setData] = useState(null), [error, setError] = useState(''), [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true; setError(''); setData(null);
    Promise.resolve().then(load).then(x => { if (active) setData(x); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [key, version]); // The key describes the request.
  return { data, error, reload: () => setVersion(v => v + 1) };
}
function useAction() {
  const [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  async function run(fn) {
    if (busy) return false;
    setBusy(true); setMessage('');
    try { await fn(); return true; } catch (e) { setMessage(e.message || 'Request failed.'); return false; }
    finally { setBusy(false); }
  }
  return { run, busy, message, setMessage };
}
function Select({ name, label, rows, value, onChange, required = false, empty = 'All' }) {
  return <label>{label}<select name={name} value={value} onChange={onChange} required={required} defaultValue={value === undefined ? '' : undefined}>
    <option value="">{empty}</option>{rows.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
  </select></label>;
}
const examRows = EXAMS.map(x => [x.slug, x.name]);
const subjectRows = SUBJECTS.map(x => [x.slug, x.name]);
const languageRows = LANGUAGES.map(x => [x.code, x.name]);
function Notice({ text }) { return text ? <p role="alert" className="community-notice">{text}</p> : null; }
export function SearchBar() {
  const navigate=useNavigate();
  const [q, setQ] = useState(''), [suggestions, setSuggestions] = useState([]), [focused, setFocused] = useState(false);
  useEffect(() => {
    let active = true;
    if (q.trim().length < 2 || !focused) { setSuggestions([]); return; }
    const timer = setTimeout(() => searchCommunity(q.trim()).then(r => { if (active) setSuggestions(r.slice(0, 5)); })
      .catch(() => { if (active) setSuggestions([]); }), 200);
    return () => { active = false; clearTimeout(timer); };
  }, [q, focused]);
  return <form className="community-searchbar" action="/search" onSubmit={e => {
    e.preventDefault(); const term = q.trim(); if (!term) return;
    setFocused(false); navigate('/search?q=' + encodeURIComponent(term));
  }}>
    <input type="search" aria-label="Global search" placeholder="Search CROW learning and community"
      value={q} onChange={e => setQ(e.target.value)} onFocus={() => setFocused(true)}
      onBlur={() => setTimeout(() => setFocused(false), 150)} />
    <button type="submit" aria-label="Search">Search</button>
    {focused && suggestions.length > 0 && <div className="community-suggestions">{suggestions.map(r =>
      <Link key={r.category + r.id} to={r.path} onClick={() => { setQ(''); setFocused(false); }}>{r.title} <small>{r.category}</small></Link>)}
    </div>}
  </form>;
}
export function SearchPage() {
  const [params, setParams] = useSearchParams(), a = useAction();
  const q = params.get('q') || '', filters = Object.fromEntries([...params].filter(([k]) => k !== 'q'));
  const result = useLoad(() => q.length >= 2 ? searchCommunity(q, filters) : [], params.toString());
  const settings = useLoad(() => community('settings'), 'settings');
  useEffect(() => { if (q.length >= 2) community('recent', { term: q }).catch(() => {}); }, [q]);
  function update(k, v) { const next = new URLSearchParams(params); if (v) next.set(k,v); else next.delete(k); setParams(next); }
  return <main className="community-page"><h1>Global Search</h1><p>Find published learning content and educational discussions.</p>
    <form onSubmit={e => { e.preventDefault(); update('q', values(e).q.trim()); }} className="community-row">
      <input name="q" aria-label="Search terms" placeholder="Search topics or titles" defaultValue={q} key={q} maxLength={120} />
      <button>Search</button></form>
    <div className="community-tabs"><button onClick={() => update('category','')} aria-pressed={!filters.category}>All</button>
      {SEARCH_CATEGORIES.map(([id,label]) => <button key={id} aria-pressed={filters.category === id} onClick={() => update('category',id)}>{label}</button>)}</div>
    <div className="community-filters">
      {[['exam','Exam',examRows],['subject','Subject',subjectRows],['language','Language',languageRows],
        ['price','Price',[['free','Free'],['paid','Paid']]],['difficulty','Difficulty',['introductory','intermediate','advanced'].map(x=>[x,x])],
        ['mode','Format',['live','upcoming','recorded','profile','discussion','notice'].map(x=>[x,x])]].map(([k,l,rows]) =>
        <Select key={k} label={l} name={k} rows={rows} value={filters[k] || ''} onChange={e => update(k,e.target.value)}/>)}
      {['topic','after','before'].map(k => <label key={k}>{k}<input type={k === 'topic' ? 'text' : 'date'} value={filters[k] || ''}
        onChange={e => update(k,e.target.value)} /></label>)}
    </div>
    <Notice text={result.error || a.message}/>
    {q.length < 2 ? <section><h2>Recent searches</h2>{settings.data?.recent?.map(s => <button key={s} onClick={() => update('q',s)}>{s}</button>)}
      <button onClick={() => a.run(async () => { await community('clear_recent'); settings.reload(); })}>Clear history</button></section> :
      <section><h2>Results</h2>{result.data?.length ? result.data.map(r => <article className="community-item" key={r.category+r.id}>
        <small>{r.category} · {r.price} · {r.topic}</small><Link to={r.path}>{r.title}</Link><p>{r.description?.slice(0,180)}</p>
      </article>) : !result.error && <p>No matching published content.</p>}</section>}
  </main>;
}
export function CommunityPage() {
  const { user } = useAuth(), [params,setParams] = useSearchParams(), a = useAction();
  const thread = params.get('thread'), filters = Object.fromEntries(params);
  const list = useLoad(() => community('read', { ...filters, saved: filters.saved === '1', unanswered: filters.unanswered === '1' }),
    params.toString());
  const replies = useLoad(() => thread ? community('replies',{ thread }) : [], thread || '');
  const [fileUrl,setFileUrl] = useState('');
  function filter(k,v) { const next = new URLSearchParams(params); if(k!=='offset') next.delete('offset');
    if (v) next.set(k,v); else next.delete(k); setParams(next); }
  async function act(action,p) { if (await a.run(() => community(action,p))) { list.reload(); replies.reload(); } }
  async function create(e) {
    e.preventDefault(); const form=e.currentTarget, f=values(e), file=f.attachment; delete f.attachment;
    const ok=await a.run(async () => {
      let path;
      try {
        if (file?.size) path=await uploadCommunityPdf(file,user.id);
        const id=await community('thread_create',{...f, anonymous:f.anonymous==='on', attachment:path || null,
          attachmentRights:f.attachmentRights==='on'});
        setParams({thread:id}); list.reload();
      } catch (err) { if (path) await removeUnlinkedPdf(path).catch(()=>{}); throw err; }
    });
    if (ok) form.reset();
  }
  async function report(type,id) {
    const reason=window.prompt('Reason for report'); if (reason) await act('report',{type,id,reason});
  }
  const selected=list.data?.find(x=>x.id===thread);
  return <main className="community-page"><h1>Public Interaction Box</h1>
    <p>Educational questions, PYQs and preparation discussions.</p><Notice text={a.message || list.error || replies.error}/>
    {thread ? <>
      <button onClick={()=>{setFileUrl('');filter('thread','');}}>All discussions</button>
      {selected && <article className="community-item"><small>{selected.exam} · {selected.subject} · {selected.author}</small>
        <h2>{selected.title}</h2><MathText text={selected.body}/>
        <div className="community-row">
          <button onClick={()=>act('save',{thread,enabled:!selected.saved})}>{selected.saved?'Unsave':'Save'}</button>
          <button onClick={()=>report('thread',thread)}>Report</button>
          <button onClick={()=>report('copyright',thread)}>Copyright complaint</button>
          {selected.hasAttachment && <button onClick={()=>a.run(async()=>setFileUrl(await communityPdf(thread)))}>Open attachment</button>}
          {fileUrl && <a href={fileUrl} target="_blank" rel="noreferrer">View authorized PDF</a>}
        </div></article>}
      <h2>Answers and comments</h2>
      {replies.data?.map(r=><article className="community-item" key={r.id}>
        <small>{r.author} · {dateLabel(r.createdAt)} {selected?.accepted===r.id && '· Accepted answer'}</small>
        <MathText text={r.body}/>
        <div className="community-row">
          <button disabled={r.mine} onClick={()=>act('vote',{reply:r.id,enabled:!r.voted})}>Helpful ({r.votes}) {r.voted?'✓':''}</button>
          {selected?.mine && !r.parent && <button onClick={()=>act('accept',{reply:r.id})}>Accept answer</button>}
          <button onClick={()=>report('reply',r.id)}>Report</button>
        </div>
        <form className="community-row" onSubmit={e=>{e.preventDefault();const f=values(e);act('reply_create',{thread,parent:r.id,body:f.body,anonymous:f.anonymous==='on'});e.currentTarget.reset();}}>
          <input name="body" required maxLength={6000} placeholder="Follow-up comment" aria-label="Follow-up comment"/>
          <label><input type="checkbox" name="anonymous"/> Anonymous</label><button disabled={a.busy}>Reply</button>
        </form>
      </article>)}
      {selected && <form className="community-form" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,f=values(e);
        if(await a.run(()=>community('reply_create',{thread,body:f.body,anonymous:f.anonymous==='on'}))) {form.reset();replies.reload();list.reload();}}}>
        <label>Your answer<textarea name="body" required maxLength={6000}/></label>
        <label><input name="anonymous" type="checkbox"/> Present anonymously</label><button disabled={a.busy}>Post answer</button>
      </form>}
    </> : <>
      <div className="community-filters">
        {[['exam','Exam',examRows],['subject','Subject',subjectRows],['language','Language',languageRows]].map(([k,l,rows])=>
          <Select key={k} name={k} label={l} rows={rows} value={filters[k]||''} onChange={e=>filter(k,e.target.value)}/>)}
        <label>Topic<input value={filters.topic||''} onChange={e=>filter('topic',e.target.value)}/></label>
        <label>Search discussions<input type="search" value={filters.q||''} maxLength={120} onChange={e=>filter('q',e.target.value)}/></label>
        <label><input type="checkbox" checked={filters.unanswered==='1'} onChange={e=>filter('unanswered',e.target.checked?'1':'')}/> Unanswered</label>
        <label><input type="checkbox" checked={filters.saved==='1'} onChange={e=>filter('saved',e.target.checked?'1':'')}/> Saved</label>
      </div>
      {list.data?.length===0 && <p>No discussions match yet.</p>}
      {list.data?.map(t=><article className="community-item" key={t.id}>
        <small>{t.exam} · {t.subject} · {t.topic} · {t.author} · {dateLabel(t.activityAt)}</small>
        <Link to={'/qa?thread='+t.id}>{t.title}</Link><p>{t.replies} replies {t.accepted?'· Answer accepted':''}</p>
      </article>)}
      {Number(filters.offset)>0 && <button onClick={()=>filter('offset',String(Math.max(0,Number(filters.offset)-100)))}>Previous discussions</button>}
      {list.data?.length===100 && <button onClick={()=>filter('offset',String(Number(filters.offset||0)+100))}>Next discussions</button>}
      <details><summary>Ask an educational question</summary><form className="community-form" onSubmit={create}>
        <label>Title<input name="title" required minLength={8} maxLength={160}/></label>
        <label>Question<textarea name="body" required minLength={10} maxLength={6000} placeholder="Use $...$ for inline mathematical expressions"/></label>
        <div className="community-filters">
          <Select name="exam" label="Exam" rows={examRows} required empty="Choose exam"/>
          <Select name="subject" label="Subject" rows={subjectRows} required empty="Choose subject"/>
          <Select name="language" label="Language" rows={languageRows} required empty="Choose language"/>
          <Select name="kind" label="Discussion type" rows={['doubt','strategy','pyq','question'].map(x=>[x,x])} required empty="Choose type"/>
        </div>
        <label>Topic<input name="topic" required maxLength={160}/></label>
        <label><input name="anonymous" type="checkbox"/> Present anonymously</label>
        <label>Authorized educational PDF, up to 5 MB<input name="attachment" type="file" accept="application/pdf"/></label>
        <label><input name="attachmentRights" type="checkbox"/> I have permission to share the attached PDF</label>
        <small>Anonymous posts cannot include files because storage paths identify the uploader.</small>
        <button disabled={a.busy}>Post discussion</button>
      </form></details>
    </>}
  </main>;
}

const jobCategories=['railway','ssc','banking','upsc','state-psc','technical','other'];
const jobDetails=[['vacancies','Vacancies'],['qualifications','Educational qualifications'],['age','Age eligibility'],
  ['categoryRequirements','Category requirements'],['fees','Application fees'],['selection','Selection process'],
  ['pattern','Exam pattern'],['syllabus','Syllabus'],['notification','Official notification link or reference'],
  ['admitCard','Admit card updates'],['examDates','Exam dates'],['results','Results and cutoffs'],['verification','Document verification']];
export function JobsPage() {
  const [params,setParams]=useSearchParams(), a=useAction(), [exam,setExam]=useState({}), [saved,setSaved]=useState(false);
  const jobs=useLoad(()=>community('jobs'),'jobs'), category=params.get('category')||'', id=params.get('id');
  const rows=(jobs.data||[]).filter(j=>(!category||j.category===category)&&(!id||j.id===id)&&(!saved||j.state));
  async function submit(e) {
    e.preventDefault();const form=e.currentTarget,f=values(e),details={};
    for(const [k] of jobDetails) {details[k]=f[k]||''; delete f[k];}
    if(await a.run(()=>community('job_submit',{...f,details}))) {form.reset();jobs.reload();}
  }
  async function save(j,state) {if(await a.run(()=>community('job_save',{id:j.id,state}))) jobs.reload();}
  async function calendar(j) {
    await a.run(async()=>{
      if(!exam[j.id]) throw Error('Choose an examination for the calendar.');
      const rows=await query(supabase.from('exams').select('id').eq('slug',exam[j.id]).single());
      await rpc('crow_preparation_change',{action:'target_create',payload:{examId:rows.id,title:'Application deadline: '+j.title,
        date:j.closes,targetType:'milestone',requestKey:j.id}});
      a.setMessage('Deadline added to your private preparation calendar.');
    });
  }
  return <main className="community-page"><h1>Job and Recruitment Hub</h1>
    <p>Officially verified notices and privately tracked application deadlines.</p><Notice text={a.message||jobs.error}/>
    <div className="community-filters"><Select label="Recruitment category" name="category" rows={jobCategories.map(x=>[x,x])}
      value={category} onChange={e=>{const n=new URLSearchParams(params);if(e.target.value)n.set('category',e.target.value);else n.delete('category');setParams(n);}}/>
      <label><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)}/> My saved opportunities</label>
      {id && <button onClick={()=>setParams({})}>All opportunities</button>}
    </div>
    {!rows.length && <p>No verified recruitment notices match. Submit an official source for review.</p>}
    {rows.map(j=><article className="community-item" key={j.id}>
      <small>{j.status==='verified'?'Verified source':'Community submission · unverified'} · {j.organization} · {j.notice}</small>
      <h2>{j.title}</h2><p>Published {dateLabel(j.published)} · Opens {dateLabel(j.opens)} · Closes {dateLabel(j.closes)}</p>
      <p>Last verified {dateLabel(j.verifiedAt)}</p>
      {j.officialUrl?.startsWith('https://') && <a href={j.officialUrl} target="_blank" rel="noreferrer">{j.status==='verified'?'Official source':'Submitted source'}</a>}
      {j.status==='verified' && j.applicationUrl?.startsWith('https://') &&
        <p><a href={j.applicationUrl} target="_blank" rel="noreferrer">Official application link</a></p>}
      <details><summary>Eligibility and updates</summary>{jobDetails.map(([k,l])=><p key={k}><strong>{l}</strong> {j.details?.[k]||'Not provided'}</p>)}</details>
      {j.status==='verified' && <>
        <div className="community-row">{['interested','applied','scheduled','completed','none'].map(s=><button key={s}
          aria-pressed={j.state===s} onClick={()=>save(j,s)}>{s==='none'?'Remove saved':s}</button>)}</div>
        <div className="community-row"><Select label="Calendar exam" name="exam" rows={examRows} value={exam[j.id]||''}
          onChange={e=>setExam({...exam,[j.id]:e.target.value})}/><button onClick={()=>calendar(j)}>Add deadline to calendar</button></div>
      </>}
    </article>)}
    <details><summary>Submit a recruitment notice for review</summary><form className="community-form" onSubmit={submit}>
      {[['organization','Recruiting organization'],['title','Examination name'],['notice','Notification number']].map(([k,l])=>
        <label key={k}>{l}<input name={k} required maxLength={180}/></label>)}
      <Select name="category" label="Category" rows={jobCategories.map(x=>[x,x])} required empty="Choose category"/>
      {[['published','Publication date'],['opens','Applications open'],['closes','Application deadline']].map(([k,l])=>
        <label key={k}>{l}<input type="date" name={k} required/></label>)}
      <label>Official source URL<input type="url" name="official_url" required pattern="https://.*"/></label>
      <label>Official application URL, if available<input type="url" name="application_url" pattern="https://.*"/></label>
      {jobDetails.map(([k,l])=><label key={k}>{l}<input name={k} maxLength={1000}/></label>)}
      <button disabled={a.busy}>Submit for verification</button>
    </form></details>
  </main>;
}
const noticeKinds=[['discussion_reply','Discussion replies'],['accepted_answer','Accepted answers'],
  ['creator_announcement','Followed creator announcements'],['upcoming_session','Upcoming sessions'],
  ['job_deadline','Recruitment deadlines'],['job_update','Recruitment updates'],['academy_announcement','Academy announcements']];
export function NotificationPreferences() {
  const settings=useLoad(()=>community('settings'),'notice-settings'), a=useAction();
  const disabled=settings.data?.disabled || [];
  async function toggle(k,on) {
    const next=on?disabled.filter(x=>x!==k):[...new Set([...disabled,k])];
    if(await a.run(()=>community('preferences',{disabled:next}))) settings.reload();
  }
  return <section className="community-page"><h2>Community notification preferences</h2>
    <Notice text={a.message||settings.error}/>{noticeKinds.map(([k,l])=><label key={k}>
      <input type="checkbox" checked={!disabled.includes(k)} disabled={!settings.data||a.busy}
        onChange={e=>toggle(k,e.target.checked)}/> {l}</label>)}
  </section>;
}
export function CommunityAdminPage() {
  const staff=useLoad(()=>community('staff'),'staff'),a=useAction(),[documentUrl,setDocumentUrl]=useState('');
  async function act(action,p) {if(await a.run(()=>community(action,p))) staff.reload();}
  function reasonAction(action,p) {
    const reason=window.prompt('Reason for this administrative decision'); if(reason) act(action,{...p,reason});
  }
  async function updateJob(j,e) {
    e.preventDefault(); const f=values(e),details={...j.details};
    for(const [k] of jobDetails) if(k in f) details[k]=f[k];
    await act('job_update',{id:j.id,published:f.published,opens:f.opens,closes:f.closes,official_url:f.official_url,
      application_url:f.application_url,details,reason:f.reason});
  }
  return <main className="community-page"><h1>Platform moderation</h1>
    <p>Access is limited to separately provisioned staff scopes.</p><Notice text={a.message||staff.error}/>
    {staff.data?.scopes?.includes('moderation') && <section><h2>Reports</h2>
      {staff.data.reports.map(r=><article className="community-item" key={r.id}><p>{r.targetType} · {r.status}</p>
        <p>{r.reason}</p>{r.status==='open' && <button onClick={()=>reasonAction('moderate',
          {type:r.targetType==='copyright'?'thread':r.targetType,id:r.target})}>Remove reported content</button>}</article>)}</section>}
    {staff.data?.scopes?.includes('recruitment') && <section><h2>Recruitment verification</h2>
      {staff.data.jobs.map(j=><article className="community-item" key={j.id}><h3>{j.title} · {j.status}</h3>
        <p>{j.organization} · {j.officialUrl}</p>
        {j.officialUrl?.startsWith('https://') && <a href={j.officialUrl} target="_blank" rel="noreferrer">Review source</a>}
        {j.applicationUrl?.startsWith('https://') && <p><a href={j.applicationUrl} target="_blank" rel="noreferrer">Review application link</a></p>}
        {j.status==='submitted' ? ['verified','rejected'].map(decision=><button key={decision}
          onClick={()=>reasonAction('job_verify',{id:j.id,decision})}>{decision}</button>) :
          <details><summary>Update verified notice after checking official source</summary>
            <form className="community-form" onSubmit={e=>updateJob(j,e)}>
              {['published','opens','closes'].map(k=><label key={k}>{k}<input name={k} type="date" required defaultValue={j[k]}/></label>)}
              <label>Official source<input name="official_url" type="url" required defaultValue={j.officialUrl}/></label>
              <label>Official application URL<input name="application_url" type="url" defaultValue={j.applicationUrl||''}/></label>
              {jobDetails.map(([k,l])=><label key={k}>{l}<input name={k} defaultValue={j.details?.[k]||''}/></label>)}
              <label>Review reason<input name="reason" required minLength={5}/></label><button>Publish verified update</button>
            </form></details>}
      </article>)}</section>}
    {staff.data?.scopes?.includes('verification') && <section><h2>Identity verification</h2>
      {['creators','institutes'].map(group=><div key={group}>{staff.data.verification?.[group]?.map(x=>
        <article key={x.id} className="community-item"><h3>{x.displayHandle||x.name}</h3><p>{x.verificationNotes}</p>
          {x.documents?.map(d=><button key={d.id} onClick={()=>a.run(async()=>setDocumentUrl(await reviewDocument(x.id,d.id)))}>
            Review {d.title}</button>)}
          {['approved','rejected'].map(decision=><button key={decision} onClick={()=>reasonAction('verify_identity',
            {type:group==='creators'?'creator':'institute',id:x.id,decision})}>{decision}</button>)}
        </article>)}</div>)}
      {documentUrl && <a href={documentUrl} target="_blank" rel="noreferrer">Open authorized verification document</a>}
    </section>}
    {staff.data?.scopes?.includes('restrictions') && <section><h2>Account restrictions</h2>
      <form className="community-form" onSubmit={e=>{e.preventDefault();const f=values(e);act(f.action,{id:f.id,reason:f.reason});}}>
        <label>Account ID<input name="id" required pattern="[0-9a-fA-F-]{36}"/></label>
        <Select name="action" label="Decision" rows={[['restrict','Suspend'],['restore','Restore']]} required/>
        <label>Reason<input name="reason" minLength={5} required/></label><button>Apply decision</button>
      </form></section>}
    <section><h2>Moderation audit</h2>{staff.data?.audit?.map((x,i)=><p key={i}>{x.action} · {x.reason} · {dateLabel(x.createdAt)}</p>)}</section>
  </main>;
}
