import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { LiveDiscovery } from '../live/LiveRoomsPage';
import { HourlyDiscovery } from '../learning/HourlyPages';
import { AcademyDiscovery } from '../academies/AcademyEcosystem';
import { MarketDiscovery } from '../marketplace/MarketPages';
import { EXAMS, SUBJECTS, LANGUAGES, getExamBySlug, getSubjectBySlug, getLanguageByCode } from '../../config/taxonomy';
import { useAuth } from '../../context/AuthContext';
import { CATEGORIES, listBriefings, briefingMedia, rankBriefings } from '../../lib/briefings/service';
import { BriefingActions, shareBriefing } from '../briefings/BriefingActions';
import { BriefingArt } from './BriefingArt';
import './briefings.css';

export function BriefingCard({item, onChange}) {
  const {user}=useAuth();
  const [params]=useSearchParams();
  const anchor=useRef(null),[poster,setPoster]=useState(null);
  useEffect(()=>{
    if(item.fixture||!('IntersectionObserver' in window))return;
    let active=true;
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){
        observer.disconnect();briefingMedia(user,item.id).then(m=>{if(active)setPoster(m.poster);}).catch(()=>{});
      }
    });
    if(anchor.current)observer.observe(anchor.current);
    return ()=>{active=false;observer.disconnect();};
  },[item.id,item.fixture,user]);
  const name=item.handle||'Creator';
  const art={art:item.art||'book',color:item.color||'#bca2ff',duration:formatDuration(item.durationSeconds)};
  return <article className="briefing">
    <Link ref={anchor} to={'/briefings/'+item.id+(params.size?'?'+params.toString():'')} aria-label={'Watch '+item.title} className="block">
      <div className="briefing-art-wrap"><BriefingArt item={art} />
        <span className="briefing-play" aria-hidden="true"><Play size={15} fill="currentColor"/></span>
        {poster&&<img className="briefing-poster" src={poster} alt="" loading="lazy" decoding="async" onError={()=>setPoster(null)}/>}</div>
    </Link>
    <p className="mt-3 text-xs text-[var(--crow-accent-lavender)]">{getExamBySlug(item.exam)?.name} · {getSubjectBySlug(item.subject)?.name}</p>
    <h2 className="mt-1 font-bold leading-snug">{item.title}</h2>
    <Link className="text-xs underline" to={'/creators/'+name}>{item.creatorName||name}</Link>
    <p className="text-xs text-[var(--crow-text-secondary)]">{item.topic} · {getLanguageByCode(item.language)?.name}</p>
    <BriefingActions item={item} onChange={onChange}/>
  </article>;
}
export function formatDuration(seconds) {
  const n=Math.max(0,Number(seconds)||0);
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0');
}
export function DiscoveryHomePage() {
  return <div className="discovery-home">
    <header className="discovery-heading"><p>Explore CROW</p><h1>Discover on CROW</h1>
      <span>Educational sessions, short lessons and resources for your examinations.</span></header>
    <LiveDiscovery publishedOnly />
    <StudentHomePage embedded />
    <HourlyDiscovery />
    <AcademyDiscovery />
    <MarketDiscovery />
    <nav aria-label="More discovery" className="discovery-links">
      <Link to="/qa">Public Interaction Box</Link><Link to="/assessments">Assessments</Link>
      <Link to="/resources">Educational resources</Link><Link to="/resources?category=roadmap">Published roadmaps</Link>
      <Link to="/jobs">Job and recruitment hub</Link><Link to="/search">Global search</Link>
    </nav>
  </div>;
}

export function StudentHomePage({ embedded=false }) {
  const {user,backendStatus}=useAuth();
  const [params,setParams]=useSearchParams();
  const client=useQueryClient();
  const [limit,setLimit]=useState(12);
  const [topic,setTopic]=useState('');
  const exam=params.get('exam')||'',subject=params.get('subject')||'',language=params.get('language')||'',
    category=params.get('category')||'',mine=params.has('mine');
  const key=['briefing-discovery',user.id,exam,subject,language,category,mine,embedded,
    user.targetExamSlugs,user.targetSubjectSlugs,user.preferredLanguages];
  const feed=useQuery({queryKey:key,queryFn:async()=>{
    const rows=await listBriefings(user,{exam,subject,language,category});
    const published=embedded?rows.filter(b=>!b.fixture && b.status==='published'):rows;
    return rankBriefings(mine?published.filter(b=>user.targetExamSlugs?.includes(b.exam)):published,user);
  }});
  const items=feed.data||[], loading=feed.isPending, error=feed.error?.message||'';
  useEffect(()=>{setLimit(12);},[exam,subject,language,category,mine,topic]);
  function change(key,value){
    const next=new URLSearchParams(params);
    if(key==='mine')next.delete('exam');
    if(key==='exam')next.delete('mine');
    if(value)next.set(key,value);else next.delete(key);
    setParams(next,{replace:true});
  }
  const matches=items.filter(b=>[b.topic,b.title,b.description].some(s=>s?.toLowerCase().includes(topic.trim().toLowerCase())));
  const update=(id,patch)=>client.setQueryData(key,old=>{
    if(!old)return old;
    const creator=old.find(b=>b.id===id)?.creatorId;
    return old.map(b=>b.id===id?{...b,...patch}:patch.following!==undefined&&b.creatorId===creator?{...b,following:patch.following}:b);
  });
  return <section className="briefings">
    <div className="flex flex-wrap items-center gap-3">
      {embedded?<h2 className="text-xl font-bold">Daily Briefings</h2>:<h1 className="text-2xl font-bold">Daily Briefings</h1>}
      {!embedded&&!backendStatus.isLiveBackend&&<span className="text-xs text-[var(--crow-accent-lavender)]">Fictional development previews</span>}
      <Link to="/revision-collections" className="ml-auto text-sm underline">Revision collections</Link>
    </div>
    <p className="text-sm text-[var(--crow-text-secondary)] mt-1">Discover short educational lessons across competitive examinations.</p>
    <div className="briefing-filters">
      <label><input type="search" aria-label="Search topics" placeholder="Search topics" value={topic} onChange={e=>setTopic(e.target.value)}/></label>
      <select aria-label="Examination" value={exam} onChange={e=>change('exam',e.target.value)}>
        <option value="">All exams</option>{EXAMS.map(x=><option key={x.slug} value={x.slug}>{x.name}</option>)}
      </select>
      <select aria-label="Subject" value={subject} onChange={e=>change('subject',e.target.value)}>
        <option value="">All subjects</option>{SUBJECTS.map(x=><option key={x.slug} value={x.slug}>{x.name}</option>)}
      </select>
      <select aria-label="Language" value={language} onChange={e=>change('language',e.target.value)}>
        <option value="">All languages</option>{LANGUAGES.map(x=><option key={x.code} value={x.code}>{x.name}</option>)}
      </select>
      <select aria-label="Category" value={category} onChange={e=>change('category',e.target.value)}>
        <option value="">All categories</option>{CATEGORIES.map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
      {user.targetExamSlugs?.length>0&&<button aria-pressed={mine} onClick={()=>change('mine',mine?'':'1')}>{mine?'Explore outside my exams':'My exams'}</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {loading?<p role="status">Loading briefings…</p>:matches.length?
      <><div className="briefing-grid" aria-label="Daily Briefings videos">{matches.slice(0,limit).map(item=><BriefingCard key={item.id} item={item} onChange={update}/>)}</div>
        {matches.length>limit&&<button className="underline text-sm" onClick={()=>setLimit(n=>n+12)}>Show more briefings</button>}</>:
      !error&&<p className="py-4 text-sm" role="status">{embedded&&!exam&&!subject&&!language&&!category&&!topic&&!mine?'No published Daily Briefings yet.':'No briefings match these filters.'} <button className="underline" onClick={()=>{setParams({});setTopic('');}}>Clear filters</button></p>}
    {!embedded&&<><LiveDiscovery /><HourlyDiscovery /><AcademyDiscovery /><MarketDiscovery />
    <nav aria-label="More discovery" className="flex flex-wrap gap-5 mt-6 border-t border-[var(--crow-border)] py-5 text-sm">
      <Link to="/hourly-learning">Hourly Learning</Link><Link to="/academies">CROW Academies</Link>
      <Link to="/resources">Study resources</Link><Link to="/roadmaps">Roadmaps</Link><Link to="/qa">Community discussions</Link>
      <Link to="/jobs">Job and recruitment hub</Link><Link to="/search">Global search</Link>
    </nav></>}
  </section>;
}
