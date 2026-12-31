import {useEffect, useRef, useState} from 'react';
import {Link, useNavigate, useParams, useSearchParams} from 'react-router-dom';
import {BookOpen, FileText, Sigma, ChartNoAxesCombined} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {market, categories, rupees, toPaise} from '../../lib/marketplace/service';
import {getStudySnapshot} from '../../lib/study/service';
import {getPreparationWorkspace} from '../../lib/dataAdapter';
import {studyDate} from '../../lib/studyDate';
import {learning, assessments} from '../../lib/learning/service';
import {academy} from '../../lib/academy/service';
import {EXAMS, SUBJECTS, LANGUAGES} from '../../config/taxonomy';
import {rpc} from '../../lib/database';
import {isSupabaseConfigured} from '../../lib/supabase';
import './market.css';

const label=category=>categories.find(([id])=>id===category)?.[1]||category;
function useFetch(load,deps=[]) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[version,setVersion]=useState(0);
  useEffect(()=>{
    let active=true;setError('');
    Promise.resolve().then(load).then(x=>{if(active)setData(x);}).catch(e=>{if(active)setError(e.message);});
    return()=>{active=false;};
  },[...deps,version]);
  return {data,error,reload:()=>setVersion(v=>v+1)};
}
function MarketNav() {
  const {hasRole}=useAuth();
  return <nav className="market-nav"><Link to="/resources">Explore</Link><Link to="/market/library">My purchases</Link>
    <Link to="/market/sell">My listings</Link><Link to="/market/earnings">Earnings</Link>
    <Link to="/market/bookings">Booking management</Link>
    {hasRole('platform_admin')&&<Link to="/market/admin">Financial administration</Link>}</nav>;
}
function OfferCard({item}) {
  const Icon={book:BookOpen,notes:FileText,formula:Sigma,graph:ChartNoAxesCombined}[item.coverStyle]||BookOpen;
  return <article className="market-card"><div className={'market-cover '+(item.coverStyle||'book')} aria-hidden="true"><Icon size={32}/></div>
    <small>{label(item.category)} · {item.exam} · {item.subject}</small>
    <h3><Link to={'/market/offers/'+item.id}>{item.title}</Link></h3><p>{item.description}</p>
    <p>{item.instituteId?'Academy':item.sellerHandle||'Creator'} · {item.language} · {item.difficulty}</p>
    <strong>{item.pricePaise===0?'Free':rupees(item.pricePaise)}</strong>
    <p>{item.reviewCount?item.rating?.toFixed(1)+' / 5 · '+item.reviewCount+' reviews':'No purchase reviews yet'}</p>
  </article>;
}
export function MarketDiscovery() {
  const {data}=useFetch(()=>isSupabaseConfigured?market.catalog():Promise.resolve([]),[]);
  return <section className="market-discovery"><header><h2>Study resources</h2><Link to="/resources">Explore marketplace</Link></header>
    <div className="market-grid">{data?.slice(0,3).map(x=><OfferCard key={x.id} item={x}/>)}</div>
    {data?.length===0&&<p>Published educational resources will appear here.</p>}</section>;
}
export function MarketPage() {
  const {data,error}=useFetch(()=>market.catalog());
  const [params,setParams]=useSearchParams();
  const [search,setSearch]=useState(''),[exam,setExam]=useState(''),[subject,setSubject]=useState(''),
    [language,setLanguage]=useState('');
  const category=params.get('category')||'';
  const setCategory=value=>{const next=new URLSearchParams(params);if(value)next.set('category',value);else next.delete('category');setParams(next,{replace:true});};
  const rows=(data||[]).filter(x=>(!exam||x.exam===exam)&&(!subject||x.subject===subject)&&
    (!category||x.category===category)&&(!language||x.language===language)&&
    [x.title,x.description,x.topic].join(' ').toLowerCase().includes(search.toLowerCase()));
  return <main className="market-page"><h1>Educational marketplace</h1><MarketNav/>
    <div className="market-filters"><input aria-label="Search resources" placeholder="Search title or topic" value={search} onChange={e=>setSearch(e.target.value)}/>
    {[[exam,setExam,EXAMS.map(x=>[x.slug,x.name]),'Examination'],[subject,setSubject,SUBJECTS.map(x=>[x.slug,x.name]),'Subject'],
      [language,setLanguage,LANGUAGES.map(x=>[x.code,x.name]),'Language'],[category,setCategory,categories,'Resource type']]
      .map(([v,set,options,name])=><select key={name} aria-label={name} value={v} onChange={e=>set(e.target.value)}>
        <option value="">All {name.toLowerCase()}</option>{options.map(([id,n])=><option key={id} value={id}>{n}</option>)}</select>)}</div>
    {error&&<p role="alert">{error}</p>}<div className="market-grid">{rows.map(x=><OfferCard key={x.id} item={x}/>)}</div>
    {data&&!rows.length&&<p>No matching listings.</p>}</main>;
}
function checkoutScript() {
  if(window.Razorpay) return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';
    script.onload=resolve;script.onerror=()=>reject(Error('Test checkout could not load.'));document.head.appendChild(script);
  });
}
export function MarketOfferPage() {
  const {id}=useParams(),{data,error,reload}=useFetch(()=>market.catalog(),[]);
  const {data:status}=useFetch(()=>market.status());
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[order,setOrder]=useState(null),[file,setFile]=useState('');
  const request=useRef(crypto.randomUUID());
  const item=data?.find(x=>x.id===id);
  async function run(fn) {setBusy(true);setMessage('');try{await fn();}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  async function buy(provider) {
    const result=await market.order(id,request.current,provider);setOrder(result);
    if(result.status==='paid'){setMessage('Purchase confirmed.');reload();return;}
    if(provider==='razorpay_test') {
      const data=await market.gateway(result.id,'create');await checkoutScript();
      const checkout=new window.Razorpay({key:data.keyId,order_id:data.orderId,amount:data.amount,currency:'INR',name:'CROW test checkout',
        handler:async response=>{try{const verified=await market.gateway(result.id,'verify',{
          orderId:response.razorpay_order_id,paymentId:response.razorpay_payment_id,signature:response.razorpay_signature});
          setMessage('Gateway status: '+verified.status);setOrder({...result,status:verified.status});reload();
        }catch(e){setMessage(e.message);}}});
      checkout.open();
    } else setMessage('Simulated order created. No money moves.');
  }
  async function simulate(outcome) {
    const status=await market.simulate(order.id,outcome,crypto.randomUUID());setOrder({...order,status});
    setMessage('Simulation: '+status);reload();request.current=crypto.randomUUID();
  }
  async function open(preview) {const result=await market.file(id,preview);setFile(result.url);}
  return <main className="market-page"><MarketNav/>{error&&<p role="alert">{error}</p>}
    {item?<><small>{label(item.category)} · {item.exam} · {item.subject}</small><h1>{item.title}</h1>
    <p>{item.description}</p><p>Topic · {item.topic} | Language · {item.language} | {item.difficulty}</p>
    <h2>Learning objectives</h2><p>{item.objectives}</p>
    <p>Seller · {item.instituteId?'Academy':item.sellerHandle||'Creator'}</p><p>Access · {item.accessPolicy==='download'?'Read and download':'Read in CROW'}</p>
    <strong>{item.pricePaise===0?'Free':rupees(item.pricePaise)}</strong>
    <div className="market-actions">
      {['pdf','formula','revision','question_bank','pyq'].includes(item.category)&&<>
        {item.hasPreview&&<button disabled={busy} onClick={()=>run(()=>open(true))}>Open free preview</button>}
        {item.purchased&&<button disabled={busy} onClick={()=>run(()=>open(false))}>Read purchased PDF</button>}</>}
      {!item.purchased&&item.pricePaise===0&&<button disabled={busy} onClick={()=>run(()=>buy('simulation'))}>Get free resource</button>}
      {!item.purchased&&item.pricePaise>0&&status?.simulation&&<button disabled={busy} onClick={()=>run(()=>buy('simulation'))}>Create simulated order</button>}
      {!item.purchased&&item.pricePaise>0&&status?.gatewayTest&&<button disabled={busy} onClick={()=>run(()=>buy('razorpay_test'))}>Razorpay test checkout</button>}
      {order?.status==='payment_pending'&&order.environment==='simulation'&&<>
        <button disabled={busy} onClick={()=>run(()=>simulate('captured'))}>Simulate success</button>
        <button disabled={busy} onClick={()=>run(()=>simulate('failed'))}>Simulate failure</button></>}
    </div>
    {item.pricePaise>0&&!status?.simulation&&!status?.gatewayTest&&<p>Paid checkout is disabled.</p>}
    {file&&<iframe className="market-reader" title="Resource PDF workspace" src={file}/>}
    <button onClick={()=>run(async()=>{const reason=window.prompt('Reason for reporting this listing');if(reason){await market.report(id,reason);setMessage('Report submitted.');}})}>Report listing</button>
    </>:data&&<p>Listing unavailable.</p>}{message&&<p role="status">{message}</p>}</main>;
}
export function MarketLibraryPage() {
  const {data,error,reload}=useFetch(()=>market.history());
  const navigate=useNavigate();
  const [message,setMessage]=useState('');
  const [content,setContent]=useState(null);
  async function run(fn){try{await fn();setMessage('Saved.');reload();}catch(e){setMessage(e.message);}}
  return <main className="market-page"><h1>My purchases</h1><MarketNav/>{error&&<p role="alert">{error}</p>}
    {data?.map(r=><article className="market-card" key={r.id}><h2><Link to={'/market/offers/'+r.offerId}>{r.title}</Link></h2>
      <p>{rupees(r.amount)} · {r.status} · {r.environment}</p><p>Order {r.id}</p>
      {['paid','partially_refunded'].includes(r.status)&&<div className="market-actions">
        <button onClick={()=>setContent({category:'receipt',receipt:r})}>View receipt</button>
        {['roadmap','timetable','package','mentorship','assessment','test_series','session','course'].includes(r.category)&&
          <button onClick={()=>run(async()=>{setContent({...await market.content(r.offerId),orderId:r.id});})}>Open purchased content</button>}
        <button onClick={()=>run(async()=>{const rating=Number(window.prompt('Rating from 1 to 5'));const body=window.prompt('Review (optional)')||'';
          if(rating>=1&&rating<=5) await market.review(r.id,rating,body);})}>Review purchase</button>
        {r.amount>0&&<button onClick={()=>run(async()=>{const amount=window.prompt('Refund amount in INR');const reason=window.prompt('Reason');
          if(amount&&reason)await market.refund(r.id,toPaise(amount),reason,crypto.randomUUID());})}>Request refund</button>}
        {r.amount>0&&<button onClick={()=>run(async()=>{const reason=window.prompt('Describe the dispute');
          if(reason)await market.dispute(r.id,reason);})}>Report dispute</button>}
      </div>}
      {r.status==='payment_pending'&&<button onClick={()=>run(()=>market.cancel(r.id))}>Cancel order</button>}
    </article>)}{data?.length===0&&<p>No purchases yet.</p>}
    {content&&<section className="market-card"><h2>Purchased content</h2>
      {content.receipt&&<div><h3>Receipt</h3><p>{content.receipt.title} · {rupees(content.receipt.amount)}</p>
        <p>Order {content.receipt.id} · {content.receipt.currency} · {content.receipt.environment}</p>
        <p>{new Date(content.receipt.createdAt).toLocaleString()} · {content.receipt.status}</p></div>}
      {content.snapshot?.steps?.map((s,i)=><p key={i}>{i+1}. {s.title}</p>)}
      {['assessment','test_series'].includes(content.category)&&<button onClick={()=>run(async()=>{
        const attempt=await assessments.start(content.sourceId);navigate('/attempts/'+attempt);})}>Start assessment</button>}
      {content.category==='session'&&<Link to={'/hourly-learning/'+content.sourceId}>Open session</Link>}
      {content.category==='course'&&<Link to="/my-courses">Open My Courses</Link>}
      {content.sessions?.map(s=><p key={s.id}>{s.title} · {new Date(s.startsAt).toLocaleString()}
        <button onClick={()=>run(()=>market.consume(content.orderId,s.id))}>Reserve</button>
        <button onClick={()=>run(()=>market.consume(content.orderId,s.id,true))}>Restore</button></p>)}
    </section>}{message&&<p role="status">{message}</p>}</main>;
}
export function MarketSellerPage() {
  const {user}=useAuth(),{data,error,reload}=useFetch(()=>market.catalog(true));
  const {data:sources,error:sourceError}=useFetch(async()=>{
    const day=studyDate();
    const [study,prep,sessions,tests,courses,members]=await Promise.all([
      getStudySnapshot(user.id),getPreparationWorkspace(user.id,day,day),learning.list(null,true),
      assessments.list(),academy.catalog(null,true),rpc('crow_memberships')]);
    return {docs:study.documents||[],roadmaps:prep.roadmaps||[],sessions:sessions.filter(s=>s.teacherId===user.id),
      tests:tests.filter(t=>t.ownerId===user.id&&t.status==='published'),courses:courses.filter(c=>c.staff),
      members};
  },[user.id]);
  const initial={category:'pdf',sourceId:'',instituteId:'',previewDocument:'',title:'',description:'',exam:'',subject:'',
    topic:'',language:'en',difficulty:'introductory',objectives:'',price:'',accessPolicy:'read',rights:false,
    includedSessions:[],validityDays:30,coverStyle:'book'};
  const [form,setForm]=useState(initial),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const set=(k,v)=>setForm(f=>({...f,[k]:v,...(k==='category'?{sourceId:'',includedSessions:[]}: {})}));
  const pdf=['pdf','formula','revision','question_bank','pyq'].includes(form.category);
  const packageType=['package','mentorship'].includes(form.category);
  const choices=pdf?sources?.docs: ['roadmap','timetable'].includes(form.category)?sources?.roadmaps:
    ['assessment','test_series'].includes(form.category)?sources?.tests:form.category==='session'?sources?.sessions:[];
  async function run(fn){setBusy(true);setMessage('');try{await fn();reload();}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  async function save(e){e.preventDefault();await run(async()=>{
    const course=form.category==='course';
    const sourceId=packageType?crypto.randomUUID():form.sourceId;
    const selected=course?sources?.courses.find(c=>c.batches.some(b=>b.id===sourceId)):null;
    await market.offer({...form,sourceId,instituteId:course?selected?.instituteId:form.instituteId||null,
      pricePaise:toPaise(form.price||'0'),validityDays:Number(form.validityDays)});
    setForm(initial);setMessage('Draft created. Publish it below.');
  });}
  return <main className="market-page"><h1>My marketplace listings</h1><MarketNav/>
    <p>Publish only original or appropriately licensed material. Listings start as drafts.</p>
    {(error||sourceError)&&<p role="alert">{error||sourceError}</p>}
    <form className="market-form" onSubmit={save}>
      <label>Resource type<select value={form.category} onChange={e=>set('category',e.target.value)}>
        {categories.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      {form.category==='course'?<label>Academy batch<select required value={form.sourceId} onChange={e=>set('sourceId',e.target.value)}>
        <option value="">Select batch</option>{sources?.courses.flatMap(c=>c.batches.map(b=><option key={b.id} value={b.id}>{c.title} · {b.name}</option>))}
      </select></label>:!packageType&&<label>Existing source<select required value={form.sourceId} onChange={e=>set('sourceId',e.target.value)}>
        <option value="">Select source</option>{choices?.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>}
      {packageType&&<fieldset><legend>Included paid sessions</legend>{sources?.sessions.map(s=><label key={s.id}>
        <input type="checkbox" checked={form.includedSessions.includes(s.id)} onChange={e=>set('includedSessions',e.target.checked?
          [...form.includedSessions,s.id]:form.includedSessions.filter(id=>id!==s.id))}/> {s.title}</label>)}</fieldset>}
      {!['course','session'].includes(form.category)&&<label>Price in INR, 0 for free<input required inputMode="decimal" value={form.price}
        onChange={e=>set('price',e.target.value)}/></label>}
      {['course','session'].includes(form.category)&&<p>Price comes from the existing course or session.</p>}
      {['title','description','topic','objectives'].map(k=><label key={k}>{k}<input required value={form[k]} onChange={e=>set(k,e.target.value)}/></label>)}
      {[[ 'exam',EXAMS.map(x=>[x.slug,x.name])],['subject',SUBJECTS.map(x=>[x.slug,x.name])],
        ['language',LANGUAGES.map(x=>[x.code,x.name])],['difficulty',['introductory','intermediate','advanced'].map(x=>[x,x])]]
        .map(([k,options])=><label key={k}>{k}<select required value={form[k]} onChange={e=>set(k,e.target.value)}>
          <option value="">Select</option>{options.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>)}
      {pdf&&<label>Separate free preview PDF<select value={form.previewDocument} onChange={e=>set('previewDocument',e.target.value)}>
        <option value="">No preview</option>{sources?.docs.filter(d=>d.id!==form.sourceId).map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>}
      <label>File access<select value={form.accessPolicy} onChange={e=>set('accessPolicy',e.target.value)}>
        <option value="read">Read in CROW</option><option value="download">Read and download</option></select></label>
      <label>Cover<select value={form.coverStyle} onChange={e=>set('coverStyle',e.target.value)}>
        {['book','notes','formula','graph'].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
      <label>Validity in days<input type="number" min="1" max="365" required value={form.validityDays} onChange={e=>set('validityDays',e.target.value)}/></label>
      {!['course','session'].includes(form.category)&&<label>Sell as<select value={form.instituteId} onChange={e=>set('instituteId',e.target.value)}>
        <option value="">Individual creator</option>{sources?.members?.filter(m=>m.memberRole==='institute_admin'&&m.status==='active')
          .map(m=><option key={m.institute.id} value={m.institute.id}>{m.institute.name}</option>)}</select></label>}
      <label><input required type="checkbox" checked={form.rights} onChange={e=>set('rights',e.target.checked)}/> I own the rights or have distribution permission.</label>
      <button disabled={busy}>Create draft</button>
    </form>
    {data?.map(o=><article className="market-card" key={o.id}><h2>{o.title}</h2><p>{o.status} · {rupees(o.pricePaise)}</p>
      {['draft','unpublished','published'].includes(o.status)&&['published','unpublished','archived'].filter(s=>s!==o.status).map(status=>
        <button key={status} disabled={busy} onClick={()=>run(async()=>{await market.offer({id:o.id,status,rights:true,instituteId:o.instituteId});setMessage('Listing updated.');})}>{status}</button>)}
    </article>)}{message&&<p role="status">{message}</p>}</main>;
}
export function MarketEarningsPage() {
  const {data,error}=useFetch(()=>market.earnings());
  return <main className="market-page"><h1>Seller earnings</h1><MarketNav/>{error&&<p role="alert">{error}</p>}
    <p>Ledger amounts are accounting records. Withdrawals and settlements are disabled.</p>
    {data?.orders?.map(r=><article className="market-card" key={r.id}><h2>{r.title}</h2>
      <p>Gross {rupees(r.amount)} · Commission {rupees(r.commission)} · Seller gross share {rupees(r.amount-r.commission)}</p>
      <p>{r.status} · {r.environment}</p></article>)}
    <h2>Ledger entries</h2>{data?.ledger?.map(l=><p key={l.id}>{l.debit} → {l.credit} · {rupees(l.amount)} · {l.environment}</p>)}
    <h2>Settlement history</h2>{data?.settlements?.map(s=><p key={s.id}>{rupees(s.amount)} · {s.status} · {s.environment}</p>)}
  </main>;
}
export function MarketBookingsPage() {
  const {data,error}=useFetch(()=>learning.list(null,true));
  const [params]=useSearchParams(),{user}=useAuth();
  const [selected,setSelected]=useState(''),[bookings,setBookings]=useState(null),[message,setMessage]=useState('');
  async function load(id){setSelected(id);setBookings(null);setMessage('');
    if(!id)return;try{setBookings(await market.bookings(id));}catch(e){setMessage(e.message);}}
  useEffect(()=>{if(params.get('session'))load(params.get('session'));},[params]);
  return <main className="market-page"><h1>Booking management</h1><MarketNav/>
    {error&&<p role="alert">{error}</p>}<label>Session <select value={selected} onChange={e=>load(e.target.value)}>
      <option value="">Select a managed session</option>
      {selected&&!data?.some(s=>s.id===selected)&&<option value={selected}>Selected session</option>}
      {data?.filter(s=>s.teacherId===user.id||s.id===selected).map(s=><option key={s.id} value={s.id}>{s.title}</option>)}
    </select></label>
    {bookings&&<section className="market-card"><h2>{bookings.title}</h2>
      <p>{new Date(bookings.startsAt).toLocaleString()} · {bookings.available} of {bookings.capacity} seats available</p>
      <Link to={'/classrooms/'+selected}>Open classroom</Link>
      {bookings.orders.map((r,i)=><p key={i}>{r.student} · {r.status} · {rupees(r.amount)} · Seller share {rupees(r.sellerShare)} · {r.environment}</p>)}
      {bookings.packages.map((r,i)=><p key={'p'+i}>{r.student} · Package booking</p>)}
      {bookings.freeBookings.map((r,i)=><p key={'f'+i}>{r.student} · {r.status}</p>)}
    </section>}{message&&<p role="alert">{message}</p>}</main>;
}
export function MarketAdminPage() {
  const {data,error,reload}=useFetch(()=>market.admin('read'));
  const [message,setMessage]=useState('');
  async function action(a,p){try{await market.admin(a,p);setMessage('Saved.');reload();}catch(e){setMessage(e.message);}}
  return <main className="market-page"><h1>Financial administration</h1><MarketNav/>{error&&<p role="alert">{error}</p>}
    <p>Production payments and settlements are disabled.</p>
    {data&&<><h2>Commission versions</h2>{data.rates.map(r=><p key={r.id}>{label(r.category)} · {r.bps/100}% · {r.effectiveAt}</p>)}
      <button onClick={()=>{const category=window.prompt('Category');const bps=window.prompt('Rate in basis points');
        const reason=window.prompt('Reason');const effectiveAt=window.prompt('Effective timestamp (ISO)');
        if(category&&bps&&reason&&effectiveAt)action('rate',{category,bps:Number(bps),reason,effectiveAt});}}>Add commission version</button>
      <h2>Pricing recommendations</h2>{data.pricing.map(p=><p key={p.label}>{p.label} · {rupees(p.lowPaise)}–{rupees(p.highPaise)}</p>)}
      <button onClick={()=>{const label=window.prompt('Recommendation label');const low=window.prompt('Low INR');const high=window.prompt('High INR');
        try{if(label&&low&&high)action('pricing',{label,lowPaise:toPaise(low),highPaise:toPaise(high)});}catch(e){setMessage(e.message);}
      }}>Update recommendation</button>
      <button onClick={()=>{const low=window.prompt('Minimum paid INR');const high=window.prompt('Maximum paid INR');
        try{if(low&&high)action('limits',{minPaise:toPaise(low),maxPaise:toPaise(high)});}catch(e){setMessage(e.message);}
      }}>Update paid limits</button>
      <p>Current refund policy {JSON.stringify(data.policy)}</p>
      <button onClick={()=>{const input=window.prompt('Refund policy JSON',JSON.stringify(data.policy));
        try{if(input)action('policy',{policy:JSON.parse(input)});}catch{setMessage('Invalid JSON.');}
      }}>Update refund policy</button>
      <p>Fee allocation {data.feeAllocation?JSON.stringify(data.feeAllocation):'Unreviewed'}</p>
      <button onClick={()=>{const processing=window.prompt('Processing fee allocation: platform or seller');
        const tax=window.prompt('Tax allocation: platform, seller or review');
        if(processing&&tax)action('fee_allocation',{processing,tax});
      }}>Set fee allocation</button>
      <h2>Refund requests</h2>{data.refunds.map(f=>{
        const environment=data.orders.find(r=>r.id===f.orderId)?.environment;
        return <p key={f.id}>{rupees(f.amount)} · {f.status}
        {f.status==='requested'&&<button onClick={()=>action('reject_refund',{id:f.id})}>Reject</button>}
        {f.status==='requested'&&environment==='simulation'&&<button onClick={()=>action('confirm_simulated_refund',{id:f.id})}>Confirm simulated refund</button>}
        {['requested','processing'].includes(f.status)&&environment==='razorpay_test'&&<button onClick={async()=>{
          try{const result=await market.gateway(f.id,'refund');setMessage('Test refund: '+result.status);reload();}
          catch(e){setMessage(e.message);}
        }}>Process test refund</button>}</p>;
      })}
      <h2>Reports</h2>{data.reports.map(r=><p key={r.id}>{r.reason} · {r.status}
        {r.status==='open'&&<button onClick={()=>action('moderate',{id:r.offerId})}>Suspend listing</button>}</p>)}
      <h2>Disputes</h2>{data.disputes.map(d=><p key={d.id}>{d.reason} · {d.status}
        {d.status==='open'&&<button onClick={()=>{const reason=window.prompt('Resolution reason');
          if(reason)action('resolve_dispute',{id:d.id,reason});}}>Resolve dispute</button>}</p>)}
      <h2>Orders</h2>{data.orders.map(r=><p key={r.id}>{r.title} · {rupees(r.amount)} · {r.status} · {r.environment}</p>)}
      <h2>Financial audit</h2>{data.audit.map(a=><p key={a.id}>{a.action} · {new Date(a.createdAt).toLocaleString()}</p>)}</>}
    {message&&<p role="status">{message}</p>}</main>;
}
