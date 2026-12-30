import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { learning } from '../../lib/learning/service';
import { ScreenShareController } from '../../lib/live/screenShare';
import { useLoad, dateTime } from './HourlyPages';
import './learning.css';

function Drawing({op}) {
  const {type,points=[],text}=op, a=points[0]||[0,0],b=points.at(-1)||a;
  const [x,y]=a,[xx,yy]=b, common={stroke:op.color||'#4830a0',strokeWidth:op.width||3,fill:'none',strokeLinecap:'round'};
  if(type==='text')return <text x={x} y={y} fill={common.stroke} fontSize="24">{text}</text>;
  if(type==='rect')return <rect x={Math.min(x,xx)} y={Math.min(y,yy)} width={Math.abs(xx-x)} height={Math.abs(yy-y)} {...common}/>;
  if(type==='ellipse')return <ellipse cx={(x+xx)/2} cy={(y+yy)/2} rx={Math.abs(xx-x)/2} ry={Math.abs(yy-y)/2} {...common}/>;
  if(type==='line'||type==='arrow'){
    const angle=Math.atan2(yy-y,xx-x),p=[xx-15*Math.cos(angle-.5),yy-15*Math.sin(angle-.5)],q=[xx-15*Math.cos(angle+.5),yy-15*Math.sin(angle+.5)];
    return <><line x1={x} y1={y} x2={xx} y2={yy} {...common}/>{type==='arrow'&&<polyline points={p.join(',')+' '+b.join(',')+' '+q.join(',')} {...common}/>}</>;
  }
  return <polyline points={points.map(p=>p.join(',')).join(' ')} {...common} stroke={type==='erase'?'white':common.stroke}
    strokeWidth={type==='erase'?25:common.strokeWidth}/>;
}
function Whiteboard({board,allowed,send}) {
  const [page,setPage]=useState(1),[tool,setTool]=useState('stroke'),[color,setColor]=useState('#4830a0'),[draft,setDraft]=useState(null);
  const svg=useRef(null),drawing=useRef(null);
  function point(e){const r=svg.current.getBoundingClientRect();return [
    Math.round(Math.max(0,Math.min(1000,(e.clientX-r.left)*1000/r.width))),
    Math.round(Math.max(0,Math.min(600,(e.clientY-r.top)*600/r.height)))];}
  function down(e){if(!allowed)return;const p=point(e);let text;
    if(tool==='text'){text=window.prompt('Text or mathematical symbols');if(!text)return;
      send('board',{page,operation:{type:tool,points:[p],text:text.slice(0,200),color}});return;}
    e.currentTarget.setPointerCapture(e.pointerId);drawing.current={type:tool,color,points:[p]};setDraft({...drawing.current});}
  function move(e){const d=drawing.current;if(!d)return;const p=point(e);
    if(['stroke','erase'].includes(tool)){if(d.points.length<350)d.points.push(p);}else d.points=[d.points[0],p];
    setDraft({...d,points:[...d.points]});}
  function up(){const d=drawing.current;drawing.current=null;setDraft(null);if(d)send('board',{page,operation:d});}
  function exportBoard(){const copy=svg.current.cloneNode(true);copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}));
    const a=document.createElement('a');a.href=url;a.download='crow-whiteboard-page-'+page+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  return <section className="learn-section"><h2>Collaborative whiteboard</h2><nav>
    <button disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button> Page {page}
    <button disabled={page>=100} onClick={()=>setPage(p=>p+1)}>Next</button>
    {allowed&&<><select aria-label="Drawing tool" value={tool} onChange={e=>setTool(e.target.value)}>
      {['stroke','erase','line','arrow','rect','ellipse','text'].map(t=><option key={t}>{t}</option>)}</select>
      <input aria-label="Ink color" type="color" value={color} onChange={e=>setColor(e.target.value)}/>
      <button onClick={()=>send('undo',{page})}>Undo</button><button onClick={()=>send('redo',{page})}>Redo</button></>}
    <button onClick={exportBoard}>Export page</button></nav>
    <svg ref={svg} className="class-board" viewBox="0 0 1000 600" onPointerDown={down} onPointerMove={move}
      onPointerUp={up} onPointerCancel={up}><rect width="1000" height="600" fill="white"/>
      {board.filter(x=>x.page===page).map(x=><Drawing key={x.id} op={x.operation}/>)}
      {draft&&<Drawing op={draft}/>}</svg></section>;
}
function ClassPdf({id,presentation,documents,teacher,send}) {
  const [pdf,setPdf]=useState(null),[error,setError]=useState(''),[page,setPage]=useState(1),[zoom,setZoom]=useState(100);
  const canvas=useRef(null),docId=presentation?.documentId;
  useEffect(()=>{if(presentation){setPage(presentation.page);setZoom(presentation.zoom);}},[presentation?.page,presentation?.zoom,docId]);
  useEffect(()=>{if(!docId){setPdf(null);return;}let active=true,loading;
    setPdf(null);setError('');
    (async()=>{const {url}=await learning.classroom(id,'document',docId);
      const lib=await import('pdfjs-dist');const worker=await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      lib.GlobalWorkerOptions.workerSrc=worker.default;loading=lib.getDocument({url,enableXfa:false});
      const p=await loading.promise;if(active)setPdf(p);else await p.destroy();
    })().catch(()=>{if(active)setError('Document could not be opened.');});
    return()=>{active=false;loading?.destroy();};},[id,docId]);
  useEffect(()=>{if(!pdf||!canvas.current)return;let active=true,render;
    pdf.getPage(Math.min(page,pdf.numPages)).then(p=>{if(!active||!canvas.current)return;
      const v=p.getViewport({scale:zoom/100}),c=canvas.current;c.width=v.width;c.height=v.height;
      render=p.render({canvas:c,canvasContext:c.getContext('2d'),viewport:v});render.promise.catch(()=>{});
    }).catch(()=>{});return()=>{active=false;render?.cancel();};},[pdf,page,zoom]);
  return <section className="learn-section"><h2>Shared presentation</h2>
    {teacher&&<label>Present PDF<select value={docId||''} onChange={e=>send('present',{documentId:e.target.value,page:1,zoom:100})}>
      <option value="" disabled>Choose shared PDF</option>{documents.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>}
    {presentation&&<><nav><button disabled={page<=1||!teacher} onClick={()=>send('present',{documentId:docId,page:page-1,zoom})}>Previous</button>
      Page {page} <button disabled={!teacher||page>=(pdf?.numPages||1)} onClick={()=>send('present',{documentId:docId,page:page+1,zoom})}>Next</button>
      <select aria-label="Presentation zoom" disabled={!teacher} value={zoom} onChange={e=>send('present',{documentId:docId,page,zoom:Number(e.target.value)})}>
        {[50,75,100,125,150,200].map(n=><option key={n} value={n}>{n}%</option>)}</select></nav>
      {error&&<p role="alert">{error}</p>}<div className="pdf-stage"><canvas ref={canvas}/></div></>}
  </section>;
}
function Media({track,muted=false}) {
  const el=useRef(null);
  useEffect(()=>{if(!el.current)return;const node=el.current;track.attach(node);return()=>{track.detach(node);};},[track]);
  return track.kind==='audio'?<audio ref={el} autoPlay/>:<video ref={el} autoPlay playsInline muted={muted}/>;
}
export function ClassroomPage() {
  const {id}=useParams(),{user}=useAuth();
  const {data:session,error:sessionError}=useLoad(()=>learning.list(id),[id]);
  const {data:workspace,error:workspaceError,reload}=useLoad(()=>learning.workspace(id),[id]);
  const [client,setClient]=useState(null),[status,setStatus]=useState('disconnected'),[role,setRole]=useState(''),[error,setError]=useState('');
  const [revision,setRevision]=useState(0),[devices,setDevices]=useState([]),[camera,setCamera]=useState(''),[mic,setMic]=useState('');
  const [preview,setPreview]=useState(null),[layout,setLayout]=useState('camera'),[message,setMessage]=useState(''),[kind,setKind]=useState('chat');
  const roomRef=useRef(null),share=useRef(null),previewRef=useRef(null),video=useRef(null);
  useEffect(()=>{const t=setInterval(reload,3000);return()=>clearInterval(t);},[reload]);
  useEffect(()=>{if(video.current&&preview)video.current.srcObject=preview;},[preview]);
  useEffect(()=>()=>{roomRef.current?.disconnect();share.current?.stop();previewRef.current?.getTracks().forEach(t=>t.stop());},[id]);
  const s=session?.[0], teacher=workspace?.role==='teacher',member=workspace?.members?.find(m=>m.userId===user.id);
  const canPublish=teacher||member?.publishing,canDraw=teacher||member?.annotating;
  function stopPreview(){previewRef.current?.getTracks().forEach(t=>t.stop());previewRef.current=null;setPreview(null);}
  async function previewDevices(){try{stopPreview();const stream=await navigator.mediaDevices.getUserMedia({
    video:camera?{deviceId:{exact:camera}}:true,audio:mic?{deviceId:{exact:mic}}:true});
    previewRef.current=stream;setPreview(stream);setDevices(await navigator.mediaDevices.enumerateDevices());
  }catch{setError('Device preview unavailable or permission denied.');}}
  async function join(){setError('');setStatus('connecting');try{
    const access=await learning.classroom(id,'join'),{Room,RoomEvent}=await import('livekit-client');
    const r=new Room({adaptiveStream:true,dynacast:true});roomRef.current=r;
    const update=()=>setRevision(x=>x+1);
    [RoomEvent.TrackSubscribed,RoomEvent.TrackUnsubscribed,RoomEvent.LocalTrackPublished,RoomEvent.LocalTrackUnpublished,
      RoomEvent.ParticipantConnected,RoomEvent.ParticipantDisconnected].forEach(e=>r.on(e,update));
    r.on(RoomEvent.Reconnecting,()=>setStatus('reconnecting'));r.on(RoomEvent.Reconnected,()=>setStatus('connected'));
    r.on(RoomEvent.Disconnected,()=>{setStatus('disconnected');setClient(null);});
    await r.connect(access.url,access.token);await r.startAudio().catch(()=>{});stopPreview();
    share.current=new ScreenShareController(r.localParticipant,()=>setLayout('camera'));
    setRole(access.role);setClient(r);setStatus('connected');reload();
  }catch{roomRef.current?.disconnect();setStatus('disconnected');setError('Classroom join denied or connection failed.');}}
  async function media(fn){try{await fn();setRevision(x=>x+1);}catch{setError('Media operation denied or unavailable.');}}
  async function changeLayout(v){await media(async()=>{if(v==='camera'){await share.current?.stop();setLayout(v);return;}
    if(layout==='camera')await share.current.capture(camera,true);await share.current.layout(v);setLayout(v);});}
  async function action(a,target){try{setError('');await learning.classroom(id,a,target);if(a==='end'){
    await share.current?.stop();client?.disconnect();}reload();}catch(e){setError(e.message);}}
  async function send(a,p){try{await learning.workspace(id,a,p);reload();}catch(e){setError(e.message);}}
  const tracks=client?[client.localParticipant,...client.remoteParticipants.values()].flatMap(p=>[...p.trackPublications.values()]
    .filter(x=>x.track).map(x=>({key:p.identity+':'+x.trackSid,track:x.track,local:p===client.localParticipant}))):[];
  void revision;
  if(sessionError||workspaceError)return <p role="alert">{sessionError||workspaceError}</p>;
  if(!s||!workspace)return <p>Loading classroom…</p>;
  return <main className="learn-page"><Link to={'/hourly-learning/'+id}>← Session details</Link><header><h1>{s.title}</h1><span>{status}</span></header>
    <p>{dateTime(s.startsAt)} · Interactive classroom · Recording disabled</p>{error&&<p role="alert">{error}</p>}
    {!client&&<section className="learn-section"><h2>Pre-join devices</h2><nav>
      <label>Camera<select value={camera} onChange={e=>setCamera(e.target.value)}><option value="">Default</option>
        {devices.filter(d=>d.kind==='videoinput').map(d=><option key={d.deviceId} value={d.deviceId}>{d.label||'Camera'}</option>)}</select></label>
      <label>Microphone<select value={mic} onChange={e=>setMic(e.target.value)}><option value="">Default</option>
        {devices.filter(d=>d.kind==='audioinput').map(d=><option key={d.deviceId} value={d.deviceId}>{d.label||'Microphone'}</option>)}</select></label>
      <button onClick={previewDevices}>Preview devices</button><button onClick={join} disabled={status==='connecting'}>Join classroom</button></nav>
      {preview&&<video ref={video} autoPlay muted playsInline className="device-preview"/>}</section>}
    {client&&<section className="learn-section"><div className="class-media">{tracks.map(t=><Media key={t.key} track={t.track} muted={t.local}/>)}</div>
      <nav><button disabled={!canPublish} onClick={()=>media(()=>client.localParticipant.setCameraEnabled(!client.localParticipant.isCameraEnabled,camera?{deviceId:camera}:undefined))}>Toggle camera</button>
        <button disabled={!canPublish} onClick={()=>media(()=>client.localParticipant.setMicrophoneEnabled(!client.localParticipant.isMicrophoneEnabled,mic?{deviceId:mic}:undefined))}>Toggle microphone</button>
        <select disabled={!canPublish} aria-label="Screen layout" value={layout} onChange={e=>changeLayout(e.target.value)}>
          <option value="camera">Camera only</option><option value="screen">Screen only</option><option value="overlay">Screen with camera</option><option value="side">Screen and camera side-by-side</option></select>
        <button onClick={()=>send('hand',{raised:!member?.hand})}>{member?.hand?'Lower hand':'Raise hand'}</button>
        <button onClick={()=>document.documentElement.requestFullscreen?.()}>Fullscreen</button>
        <button onClick={()=>{share.current?.stop();client.disconnect();}}>Leave</button></nav>
      {teacher&&<details><summary>Participant controls</summary>{workspace.members.filter(m=>m.userId!==user.id).map(m=><p key={m.userId}>
        {m.userId.slice(0,8)} {m.hand&&'· Hand raised'} {['publish','unpublish','annotate','unannotate','mute','remove'].map(a=>
          <button key={a} onClick={()=>action(a,m.userId)}>{a}</button>)}</p>)}
        <button onClick={()=>action('end')}>End classroom</button></details>}</section>}
    <Whiteboard board={workspace.board||[]} allowed={canDraw} send={send}/>
    <ClassPdf id={id} presentation={workspace.presentation} documents={workspace.documents||[]} teacher={teacher} send={send}/>
    <section className="learn-section"><h2>Chat and Q&A</h2><div className="class-messages">{workspace.messages?.map(m=><p key={m.id}>
      <small>{m.kind} · {m.userId.slice(0,8)}</small> {m.body}</p>)}</div>
      <form onSubmit={e=>{e.preventDefault();send(kind,{body:message});setMessage('');}}><nav>
        <select value={kind} onChange={e=>setKind(e.target.value)}><option value="chat">Chat</option><option value="question">Question</option></select>
        <input required maxLength={2000} value={message} onChange={e=>setMessage(e.target.value)}/><button>Send</button></nav></form></section>
  </main>;
}
