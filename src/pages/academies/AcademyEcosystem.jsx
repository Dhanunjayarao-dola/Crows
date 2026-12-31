import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { academy } from '../../lib/academy/service';
import { listInstitutes } from '../../lib/dataAdapter';
import { studyDate } from '../../lib/studyDate';
import { uploadStudyDocument } from '../../lib/study/service';
import { useAuth } from '../../context/AuthContext';
import { market } from '../../lib/marketplace/service';
import { useLoad, dateTime, TaxonomySelect } from '../learning/HourlyPages';
import './academy.css';

export function AcademyDiscovery() {
 const {data,error}=useLoad(()=>listInstitutes(),[]);
 return <section className="academy-section"><header><h2>CROW Academies</h2><Link to="/academies">Explore academies</Link></header>
 <div className="learn-grid">{data?.slice(0,3).map(i=><div className="learn-card" key={i.id}><h3>{i.name}</h3>
 <p>{i.description}</p><Link to={'/academies/'+i.slug}>View storefront</Link></div>)}</div>{error&&<p role="alert">{error}</p>}</section>;
}
export function CourseDiscovery() {
 const {data,error}=useLoad(()=>academy.catalog(),[]);
 const [exam,setExam]=useState(''),[subject,setSubject]=useState(''),[language,setLanguage]=useState(''),
 [duration,setDuration]=useState(''),[price,setPrice]=useState(''),[available,setAvailable]=useState(false);
 const rows=(data||[]).filter(c=>c.verified&&c.status==='published'&&(!exam||c.exams.includes(exam))&&
 (!subject||c.subjects.includes(subject))&&(!language||c.language===language)&&
 (!duration||Number(c.durationDays)<=Number(duration))&&(!price||(price==='free'?Number(c.priceInr)===0:Number(c.priceInr)>0))&&
 (!available||c.batches.some(b=>b.endsOn>=studyDate())));
 return <section className="academy-section"><h2>Explore academy courses</h2><div className="learn-form">
 <TaxonomySelect name="exam" value={exam} onChange={setExam} required={false}/>
 <TaxonomySelect name="subject" value={subject} onChange={setSubject} required={false}/>
 <TaxonomySelect name="language" value={language} onChange={setLanguage} required={false}/>
 <label>Maximum duration in days<input type="number" min="1" value={duration} onChange={e=>setDuration(e.target.value)}/></label>
 <label>Price<select value={price} onChange={e=>setPrice(e.target.value)}><option value="">Any</option><option value="free">Free</option><option value="paid">Paid</option></select></label>
 <label><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> Available batches</label></div>
 {error&&<p role="alert">{error}</p>}<CourseCards courses={rows} onChange={()=>location.reload()}/></section>;
}
export function AcademyDay({day}) {
 const {data}=useLoad(()=>academy.calendar(day),[day]);
 if(!data?.length)return null;
 return <section className="academy-section"><h2>Academy classes</h2>
 {data.map(c=><p key={c.id}><Link to={'/classrooms/'+c.id}>{c.title}</Link> · {dateTime(c.startsAt)}</p>)}</section>;
}
export function Storefront({institute}) {
 const {data,error,reload}=useLoad(()=>Promise.all([academy.catalog(institute.id),academy.workspace(institute.id)]),[institute.id]);
 const [profile,setProfile]=useState(null),[message,setMessage]=useState('');
 useEffect(()=>{academy.storefront(institute.id).then(setProfile).catch(()=>{});},[institute.id]);
 return <section className="academy-section"><h2>Academy courses</h2>
 {profile?.bannerUrl&&<img className="academy-banner" src={profile.bannerUrl} alt=""/>}
 {profile?.logoUrl&&<img className="academy-logo" src={profile.logoUrl} alt={institute.name+' logo'}/>}
 {profile?.website&&<a href={profile.website} target="_blank" rel="noreferrer">Official website</a>}
 {profile&&<button onClick={async()=>{try{await academy.work(institute.id,'follow',{follow:!profile.following});setProfile({...profile,following:!profile.following});}
 catch(e){setMessage(e.message);}}}>{profile.following?'Unfollow':'Follow academy'}</button>}
 <Link to={'/academy-workspace/'+institute.id}>Academy workspace</Link>
 {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 <CourseCards courses={data?.[0]||[]} onChange={reload}/>
 {!!profile?.faculty?.length&&<div><h3>Teaching faculty</h3>{profile.faculty.map((f,n)=>
 <p key={n}>{f.handle?<Link to={'/creators/'+f.handle}>{f.handle}</Link>:'Faculty member'} · {data?.[0]?.find(c=>c.id===f.courseId)?.title||'Course'}</p>)}</div>}
 </section>;
}
function PaidCourseLink({batch}) {
 const {data}=useLoad(()=>market.link('course',batch),[batch]);
 return data?<Link to={'/market/offers/'+data}>View test checkout</Link>:<span>Paid checkout unavailable</span>;
}
function CourseCards({courses,onChange}) {
 const [error,setError]=useState('');
 async function enrol(id,cancel){try{await academy.enrol(id,cancel);onChange();}catch(e){setError(e.message);}}
 return <div className="learn-grid">{error&&<p role="alert">{error}</p>}{courses.map(c=><article className="learn-card" key={c.id}>
 <small>{c.instituteName} · {c.status} · {c.language}</small><h3>{c.title}</h3><p>{c.description}</p>
 <p>{c.durationDays} days · {Number(c.priceInr)===0?'Free':'₹'+c.priceInr}</p>
 {c.rating!=null&&<p>{Number(c.rating).toFixed(1)}/5 · {c.reviewCount} reviews</p>}
 <details><summary>Course outline</summary>{c.modules?.map(m=><div key={m.id}><strong>{m.title}</strong>
 {m.lessons?.map(l=><p key={l.id}>{l.title} · {l.kind} {l.completed?'✓':''} {l.content?.text}{' '}
 {l.content?.referenceId&&l.kind==='pdf'&&<Link to={'/academy-materials/'+c.id+'/'+l.content.referenceId}>Read PDF</Link>}
 {l.content?.referenceId&&l.kind==='video'&&<Link to={'/briefings/'+l.content.referenceId}>Watch recording</Link>}
 {l.content?.referenceId&&l.kind==='live'&&<Link to={'/classrooms/'+l.content.referenceId}>Join classroom</Link>}
 {l.content?.referenceId&&l.kind==='assessment'&&<Link to="/assessments">Open assessment</Link>}{' '}
 {c.enrolled&&!l.completed&&<button onClick={async()=>{try{await academy.work(c.instituteId,'complete',{lessonId:l.id});onChange();}
 catch(e){setError(e.message);}}}>Mark complete</button>}</p>)}</div>)}</details>
 {c.batches?.map(b=><p key={b.id}>{b.name} · {b.startsOn} – {b.endsOn} {' '}
 {b.enrolment?<><span>{b.enrolment}</span> <button onClick={()=>enrol(b.id,true)}>Cancel</button></>:
 c.status==='published'&&!c.staff&&(Number(c.priceInr)?(c.enrolled?<Link to="/my-courses">Open My Courses</Link>:<PaidCourseLink batch={b.id}/>):
 <button onClick={()=>enrol(b.id,false)}>Enrol free</button>)}</p>)}
 </article>)}</div>;
}
const fields={
 profile:['logoUrl','bannerUrl','website','subjects'],apply_verification:[],
 course:['title','description','exams','subjects','language','objectives','difficulty','prerequisites','durationDays','validityDays','priceInr','preview'],
 status:['courseId','status'],module:['courseId','title','position'],lesson:['moduleId','title','position','kind','text','referenceId'],
 batch:['courseId','name','startsOn','endsOn','capacity'],faculty:['courseId','memberId','batchId'],
 revoke_faculty:['memberId'],document:['courseId','documentId'],verification_document:['documentId'],
 assignment:['batchId','title','instructions','dueAt'],announce:['batchId','body'],grade:['batchId','assignmentId','studentId','grade','feedback'],
 submit:['batchId','assignmentId','body','documentId'],complete:['lessonId'],review:['courseId','rating','body'],
 schedule:['batchId','memberId','title','exam','subject','topic','startsAt','durationMinutes']
};
export function AcademyWorkspace() {
 const {user}=useAuth();
 const {id}=useParams(),{data,error,reload}=useLoad(async()=>Promise.all([academy.storefront(id),academy.catalog(id,true),academy.workspace(id)]),[id]);
 const [action,setAction]=useState('course'),[values,setValues]=useState({}),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const profile=data?.[0],courses=data?.[1]||[],batches=data?.[2]||[];
 const {data:analytics}=useLoad(()=>profile?.canManage?academy.analytics(id):Promise.resolve(null),[id,profile?.canManage]);
 const actions=profile?.canManage?['profile','verification_document','apply_verification','course','status','module','lesson','batch','faculty','revoke_faculty','document','schedule','assignment','announce','grade']:
 ['assignment','announce','grade','submit','complete','review'];
 useEffect(()=>{if(profile&&!profile.canManage)setAction('submit');},[profile?.canManage]);
 async function run(e){e.preventDefault();setBusy(true);setNotice('');try{
 const p={...values};for(const k of ['exams','subjects'])if(k in p)p[k]=p[k].split(',').map(x=>x.trim()).filter(Boolean);
 for(const k of ['startsAt','dueAt'])if(p[k])p[k]=new Date(p[k]).toISOString();
 if(action==='schedule')await academy.schedule(p.batchId,p.memberId,p);
 else if(['assignment','announce','grade','submit','complete','review'].includes(action))await academy.work(id,action,p);
 else await academy.manage(id,action,p);
 setNotice('Saved.');setValues({});reload();
 }catch(err){setNotice(err.message);}finally{setBusy(false);}}
 if(error)return <p role="alert">{error}</p>;if(!profile)return <p>Loading academy…</p>;
 if(!profile.canManage&&!batches.length)return <main className="learn-page"><h1>Academy workspace</h1>
 <p>No active course or staff access.</p><Link to={'/academies/'+profile.slug}>View storefront</Link></main>;
 return <main className="learn-page"><Link to={'/academies/'+profile.slug}>Academy storefront</Link><h1>{profile.name} workspace</h1>
 <p>{profile.owner?'Owner · ':''}{profile.verificationStatus}</p>
 {analytics&&<section className="academy-section"><h2>Academy analytics</h2>
 {Object.entries(analytics).map(([k,v])=><div key={k}>{k.replaceAll('_',' ')} · {Array.isArray(v)?
 v.map((row,n)=><p key={n}>{Object.entries(row).map(([name,value])=>name+': '+value).join(' · ')}</p>):v}</div>)}</section>}
 <CourseCards courses={courses} onChange={reload}/>
 <details className="academy-section"><summary>Upload private PDF for academy work</summary>
 <form className="learn-form" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);
 try{const documentId=await uploadStudyDocument(user.id,f.get('file'),f.get('title'),'Academy');
 setNotice('Private PDF uploaded. Document ID: '+documentId);form.reset();}catch(err){setNotice(err.message);}}}>
 <label>Document title<input name="title" required/></label><label>PDF<input name="file" type="file" accept="application/pdf" required/></label>
 <button>Upload privately</button></form></details>
 {batches.map(b=><section className="academy-section" key={b.id}><h2>{b.courseTitle} · {b.name}</h2>
 <p>{b.startsOn} – {b.endsOn}</p>
 {b.staff&&<Link to={'/assessments/new?courseId='+b.courseId+'&batchId='+b.id}>Create batch assessment</Link>}
 {b.classes?.map(c=><p key={c.id}><Link to={'/classrooms/'+c.id}>{c.title}</Link> · {dateTime(c.startsAt)}
 {b.staff&&<> · <Link to={'/market/bookings?session='+c.id}>Booking management</Link></>}</p>)}
 {b.announcements?.map(a=><p key={a.id}>{a.body}</p>)}
 {b.assignments?.map(a=><article className="learn-card" key={a.id}><strong>{a.title}</strong><p>{a.instructions} · Due {dateTime(a.dueAt)}</p>
 {a.submissions?.map(s=><div key={s.studentId}><p>{s.body} {s.grade!=null&&'· '+s.grade+' · '+(s.feedback||'')}</p>
 {s.documents?.map(d=><button key={d.id} onClick={async()=>{try{const url=await academy.submissionDocument(a.id,s.studentId,d.id);
 window.open(url,'_blank','noopener,noreferrer');}catch(e){setNotice(e.message);}}}>Open {d.title}</button>)}</div>)}</article>)}
 <p>Attendance records {b.attendance?.length||0}</p>
 {b.staff&&b.results?.map((r,n)=><p key={n}>{r.title} · Student {r.studentId} · Score {r.score} · Accuracy {r.accuracy}%</p>)}
 {b.staff&&<p>Enrolments {b.students?.length||0}</p>}</section>)}
 <form className="academy-section" onSubmit={run}><h2>Workspace actions</h2>
 <label>Action<select value={action} onChange={e=>{setAction(e.target.value);setValues({});}}>
 {actions.map(a=><option key={a}>{a}</option>)}</select></label>
 <div className="learn-form">{fields[action].map(k=><label key={k}>{k}
 {k==='courseId'?<select required value={values[k]||''} onChange={e=>setValues(v=>({...v,[k]:e.target.value}))}>
 <option value="">Choose course</option>{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select>:
 <input value={values[k]||''} onChange={e=>setValues(v=>({...v,[k]:e.target.value}))}
 type={['startsOn','endsOn'].includes(k)?'date':['startsAt','dueAt'].includes(k)?'datetime-local':'text'}/>}
 </label>)}</div><button disabled={busy}>Apply action</button>{notice&&<p role="status">{notice}</p>}</form>
 {courses.filter(c=>c.staff||c.enrolled).map(c=><section key={c.id}><h2>{c.title} materials</h2>
 {c.documents?.map(d=><p key={d.id}><Link to={'/academy-materials/'+c.id+'/'+d.id}>Open {d.title}</Link></p>)}
 {c.staff&&<Link to={'/assessments/new?courseId='+c.id}>Create course assessment</Link>}
 <p><Link to="/assessments">Assessments and results</Link></p></section>)}
 </main>;
}
export function AcademyReview() {
 const {data,error,reload}=useLoad(()=>academy.reviewQueue(),[]);
 const [notice,setNotice]=useState('');
 return <main className="learn-page"><h1>Academy verification review</h1>{error&&<p role="alert">{error}</p>}
 {notice&&<p role="status">{notice}</p>}{data?.map(i=><section className="academy-section" key={i.id}>
 <h2>{i.name} · {i.status}</h2>
 {i.documents.map(d=><button key={d.id} onClick={async()=>{try{window.open(await academy.document(i.id,d.id,true),'_blank','noopener,noreferrer');}
 catch(e){setNotice(e.message);}}}>Review {d.title}</button>)}
 <p>Review history {i.history.length}</p>
 {['pending','approved','rejected','suspended'].map(d=><button key={d} onClick={async()=>{try{
 const note=window.prompt('Review reason');if(note===null)return;await academy.review(i.id,d,note);reload();setNotice('Review saved.');
 }catch(e){setNotice(e.message);}}}>{d}</button>)}</section>)}</main>;
}
export function MyCourses() {
 const {data,error,reload}=useLoad(()=>academy.catalog(null,true),[]);
 return <main className="learn-page"><h1>My Courses</h1>{error&&<p role="alert">{error}</p>}
 <CourseCards courses={data||[]} onChange={reload}/>
 {[...new Map((data||[]).map(c=>[c.instituteId,c])).values()].map(c=><Link key={c.instituteId} to={'/academy-workspace/'+c.instituteId}>{c.instituteName} workspace</Link>)}</main>;
}
