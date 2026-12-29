import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { briefingAction, briefingMedia, listBriefings, rankBriefings } from '../../lib/briefings/service';
import { getExamBySlug, getSubjectBySlug } from '../../config/taxonomy';
import { BriefingActions } from './BriefingActions';

export function BriefingPlayerPage() {
  const {id}=useParams(),{user}=useAuth(),navigate=useNavigate();
  const [params]=useSearchParams();
  const query=params.toString();
  const preview=params.has('preview');
  const [items,setItems]=useState([]),[item,setItem]=useState(null),[media,setMedia]=useState(null),
    [error,setError]=useState(''),[report,setReport]=useState(false),[reason,setReason]=useState('misleading'),[detail,setDetail]=useState('');
  const video=useRef(null),clock=useRef({start:null,ms:0,sent:false}),gesture=useRef(null),wheel=useRef(0);
  useEffect(()=>{
    let active=true;setItem(null);setMedia(null);setError('');clock.current={start:null,ms:0,sent:false};
    const filters=Object.fromEntries(new URLSearchParams(query));
    Promise.all([listBriefings(user,{id,own:preview}),preview?Promise.resolve([]):listBriefings(user,filters)]).then(async ([rows,feed])=>{
      if(!rows[0])throw new Error('Briefing unavailable.');
      const m=await briefingMedia(user,id);
      if(active){setItem(rows[0]);setItems(rankBriefings(filters.mine?feed.filter(b=>user.targetExamSlugs?.includes(b.exam)):feed,user));setMedia(m);}
      else if(m.video?.startsWith('blob:'))URL.revokeObjectURL(m.video);
    }).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[id,user,query]);
  useEffect(()=>()=>{if(media?.video?.startsWith('blob:'))URL.revokeObjectURL(media.video);},[media]);
  const index=items.findIndex(b=>b.id===id);
  function move(n){const next=items[index+n];if(next)navigate('/briefings/'+next.id+(query?'?'+query:''));}
  useEffect(()=>{
    function key(e){
      if(['INPUT','TEXTAREA','SELECT','BUTTON','VIDEO'].includes(e.target.tagName)||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();move(e.key==='ArrowDown'?1:-1);}
    }
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  });
  function stop(){
    const c=clock.current;
    if(c.start!==null){c.ms+=performance.now()-c.start;c.start=null;}
    if(!preview&&!c.sent&&item&&c.ms/1000>=Math.min(10,item.durationSeconds)){
      c.sent=true;briefingAction(user,id,'reach',true,Math.min(item.durationSeconds,Math.floor(c.ms/1000))).catch(()=>{});
    }
  }
  useEffect(()=>{
    function visibility(){if(document.hidden){video.current?.pause();}}
    document.addEventListener('visibilitychange',visibility);return ()=>document.removeEventListener('visibilitychange',visibility);
  },[]);
  const update=(_id,patch)=>setItem(old=>({...old,...patch}));
  return <div className="briefing-player">
    <Link to="/">← Home discovery</Link>
    {error&&<p role="alert">{error}</p>}
    {!error&&!item&&<p role="status">Opening briefing…</p>}
    {item&&media&&<div className="player-layout">
      <div className="portrait-player" onTouchStart={e=>{gesture.current=e.touches[0].clientY;}}
        onTouchEnd={e=>{if(gesture.current!==null){const dy=gesture.current-e.changedTouches[0].clientY;if(Math.abs(dy)>80)move(dy>0?1:-1);gesture.current=null;}}}
        onWheel={e=>{if(Math.abs(e.deltaY)>80&&Date.now()-wheel.current>1000){wheel.current=Date.now();move(e.deltaY>0?1:-1);}}}>
        <video key={id} ref={video} src={media.video||undefined} poster={media.poster||undefined} crossOrigin="anonymous" controls playsInline preload="metadata"
          onPlaying={()=>{if(clock.current.start===null)clock.current.start=performance.now();}}
          onPause={stop} onEnded={stop} onWaiting={stop} onTimeUpdate={()=>{const c=clock.current;if(c.start!==null&&item&&
            (c.ms+performance.now()-c.start)/1000>=Math.min(10,item.durationSeconds))stop(),c.start=performance.now();}}>
          {media.captions&&<track kind="captions" src={media.captions} srcLang={item.language} label="Captions"/>}
        </video>
      </div>
      <section className="player-details">
        <p className="text-xs text-[var(--crow-accent-lavender)]">{getExamBySlug(item.exam)?.name} · {getSubjectBySlug(item.subject)?.name} · {item.topic}</p>
        <h1 className="text-2xl font-bold">{item.title}</h1>
        <Link className="underline" to={'/creators/'+item.handle}>{item.handle}</Link>
        <p>{item.description}</p>
        <p className="text-xs">{preview?'Private preview':item.officialVerified?'Verified official notice':'Creator information'} · {item.publishedAt?.slice(0,10)}</p>
        {item.sourceUrl&&<a href={item.sourceUrl} target="_blank" rel="noreferrer" className="underline">Source notice ↗</a>}
        {item.sourceDate&&<p>Source published {item.sourceDate}</p>}
        {item.deadline&&<p>Deadline {item.deadline}</p>}
        {!preview&&<><BriefingActions item={item} onChange={update}/>
        <button aria-pressed={!!item.helpful} onClick={async()=>{try{await briefingAction(user,id,'helpful',!item.helpful);update(id,{helpful:!item.helpful});}catch(e){setError(e.message);}}}>Helpful feedback</button>
        <button onClick={()=>setReport(!report)}>Report content</button>
        {report&&<form onSubmit={async e=>{e.preventDefault();try{await briefingAction(user,id,'report',true,reason+':'+detail);setReport(false);}catch(err){setError(err.message);}}}>
          <select aria-label="Report reason" value={reason} onChange={e=>setReason(e.target.value)}>
            <option value="misleading">Misleading information</option><option value="copyright">Copyright complaint</option><option value="other">Other</option>
          </select><textarea aria-label="Report details" maxLength={2000} value={detail} onChange={e=>setDetail(e.target.value)}/>
          <button type="submit">Submit report</button>
        </form>}</>}
        <div className="flex gap-3"><button disabled={index<=0} onClick={()=>move(-1)}>↑ Previous</button>
          <button disabled={index<0||index>=items.length-1} onClick={()=>move(1)}>↓ Next</button></div>
      </section>
    </div>}
  </div>;
}
