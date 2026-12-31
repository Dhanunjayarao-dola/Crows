import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Radio, Monitor, Users, Timer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStudyTimer } from '../../context/StudyTimerContext';
import { getPreparationWorkspace } from '../../lib/dataAdapter';
import { studyDate } from '../../lib/studyDate';
import { EXAMS, SUBJECTS, LANGUAGES, getExamBySlug, getSubjectBySlug, getLanguageByCode } from '../../config/taxonomy';
import { LIVE_MODES, modeName, localLive, listLive, createLive, liveAction, liveChat, followLive, chatSettings, rankLive } from '../../lib/live/service';
import { ScreenShareController } from '../../lib/live/screenShare';
import './live.css';

const timeLabel=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Start on demand';
const elapsed=value=>{const s=Math.max(0,Math.floor((Date.now()-Date.parse(value||Date.now()))/1000));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
function useRooms(own=false) {
  const {user}=useAuth(); const [rooms,setRooms]=useState([]),[error,setError]=useState('');
  useEffect(()=>{let active=true;const load=()=>listLive(user,{own}).then(r=>{if(active){setRooms(r);setError('');}})
    .catch(e=>{if(active)setError(e.message);});load();const timer=setInterval(load,15000);return()=>{active=false;clearInterval(timer);};},[user,own]);
  return {rooms:own?rooms:rankLive(rooms,user),error};
}
export function LiveRoomCard({room}) {
  return <Link className="live-card" to={'/study-rooms/'+room.id}>
    <div className="live-card-art">{room.thumbnailUrl?<img src={room.thumbnailUrl} alt=""/>:<Radio size={30}/>}
      <span className={'live-badge '+(room.status==='live'?'on':'')}>{room.status==='live'?'Live':'Scheduled'}</span></div>
    <strong>{room.title}</strong><small>{room.handle||'Creator'} · {modeName(room.mode)}</small>
    <small>{getExamBySlug(room.exam)?.name} · {getSubjectBySlug(room.subject)?.name}</small>
    <small>{getLanguageByCode(room.language)?.name} · {room.status==='live'?'Broadcasting':timeLabel(room.scheduledAt)}</small>
    {room.fixture&&<small>Local simulation</small>}
  </Link>;
}
export function LiveDiscovery({ publishedOnly=false }) {
  const {rooms,error}=useRooms();
  const visible=publishedOnly?rooms.filter(r=>!r.fixture):rooms;
  return <section className="live-discovery" aria-labelledby="live-discovery">
    <div className="live-heading"><h2 id="live-discovery">Live Study Rooms</h2><Link to="/study-rooms">View rooms</Link></div>
    {visible.length?<div className="live-card-strip">{visible.map(r=><LiveRoomCard key={r.id} room={r}/>)}</div>:
      <p>{error?'Live rooms are currently unavailable.':'No live or scheduled rooms right now.'}</p>}
  </section>;
}
export function LiveRoomsPage() {
  const {hasRole}=useAuth(),{rooms,error}=useRooms();
  return <main className="live-page"><div className="live-heading"><h1>Live Study Rooms</h1>
    {hasRole('individual_creator')&&<Link className="live-button" to="/study-rooms/new">Go Live or Schedule</Link>}</div>
    {localLive&&<p className="live-notice">Local simulation · No hosted audio or video is transmitted.</p>}
    {error&&<p role="alert">{error}</p>}
    {['live','scheduled'].map(status=><section key={status}><h2>{status==='live'?'Live now':'Upcoming rooms'}</h2>
      <div className="live-card-strip">{rooms.filter(r=>r.status===status).map(r=><LiveRoomCard key={r.id} room={r}/>)}</div>
      {!rooms.some(r=>r.status===status)&&<p>No {status==='live'?'live':'scheduled'} rooms.</p>}</section>)}
  </main>;
}
export function CreatorLiveRooms() {
  const {rooms,error}=useRooms(true);
  return <section className="live-page"><div className="live-heading"><h2>Live Study Rooms</h2>
    <Link className="live-button" to="/study-rooms/new">Go Live or Schedule</Link></div>
    {error&&<p role="alert">{error}</p>}{rooms.map(r=><p key={r.id}><Link className="underline" to={'/study-rooms/'+r.id}>{r.title}</Link> · {r.status}</p>)}
  </section>;
}
export function NewLiveRoom() {
  const {user,hasRole}=useAuth(), navigate=useNavigate();
  const [form,setForm]=useState({title:'',description:'',exam:'',subject:'',topic:'',language:'en',mode:'silent',chatEnabled:false,slowSeconds:3,scheduledAt:'',expectedMinutes:'',thumbnailUrl:''});
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const set=(k,v)=>setForm(f=>({...f,[k]:v,...(k==='mode'?{chatEnabled:v!=='silent'}:{})}));
  if(!hasRole('individual_creator'))return <p role="alert">Creator access required. <Link to="/creator/onboarding">Activate Creator Space</Link></p>;
  async function submit(e) {e.preventDefault();setBusy(true);setError('');try{
    const id=await createLive(user,{...form,scheduledAt:form.scheduledAt?new Date(form.scheduledAt).toISOString():null});
    navigate('/study-rooms/'+id);
  }catch(e){setError(e.message);}finally{setBusy(false);}}
  return <main className="live-page"><h1>Prepare a Study Room</h1><p>Set up a free, one-way educational broadcast.</p>
    <form className="live-form" onSubmit={submit}>
      {['title','topic','description'].map(k=><label key={k}>{k}<input required={k!=='description'} maxLength={k==='title'?140:k==='topic'?160:3000} value={form[k]} onChange={e=>set(k,e.target.value)}/></label>)}
      {[['exam',EXAMS.map(x=>[x.slug,x.name])],['subject',SUBJECTS.map(x=>[x.slug,x.name])],['language',LANGUAGES.map(x=>[x.code,x.name])],['mode',LIVE_MODES]].map(([k,options])=><label key={k}>{k}
        <select required value={form[k]} onChange={e=>set(k,e.target.value)}><option value="">Choose {k}</option>{options.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>)}
      <label>Scheduled start (optional)<input type="datetime-local" value={form.scheduledAt} onChange={e=>set('scheduledAt',e.target.value)}/></label>
      <label>Expected minutes<input type="number" min="1" max="1440" value={form.expectedMinutes} onChange={e=>set('expectedMinutes',e.target.value)}/></label>
      <label>Thumbnail HTTPS URL (optional)<input type="url" value={form.thumbnailUrl} onChange={e=>set('thumbnailUrl',e.target.value)}/></label>
      <label><input type="checkbox" checked={form.chatEnabled} onChange={e=>set('chatEnabled',e.target.checked)}/> Enable chat</label>
      <label>Chat slow mode (seconds)<input type="number" min="1" max="300" value={form.slowSeconds} onChange={e=>set('slowSeconds',Number(e.target.value))}/></label>
      {error&&<p role="alert">{error}</p>}<button disabled={busy}>Create room</button>
    </form></main>;
}
function MediaTrack({track,kind,volume=1}) {
  const ref=useRef(null);
  useEffect(()=>{if(!track||!ref.current)return;const el=ref.current;track.attach(el);return()=>{track.detach(el);};},[track]);
  useEffect(()=>{if(ref.current&&kind==='audio')ref.current.volume=volume;},[kind,volume]);
  return kind==='audio'?<audio ref={ref} autoPlay/>:<video ref={ref} autoPlay playsInline/>;
}
function Chat({room,host,connected,onModerate,onSettings}) {
  const {user}=useAuth();const [messages,setMessages]=useState([]),[body,setBody]=useState(''),[error,setError]=useState('');
  const [slow,setSlow]=useState(room.slowSeconds||3);
  useEffect(()=>{if(!connected||!room.chatEnabled||room.status!=='live')return;let active=true;
    const load=()=>liveChat(user,room.id).then(m=>{if(active){setMessages(m);setError('');}}).catch(e=>{if(active)setError(e.message);});
    load();const t=setInterval(load,5000);return()=>{active=false;clearInterval(t);};},[user,room.id,room.chatEnabled,room.status,connected]);
  async function act(action,text='',id=null){try{setMessages(await liveChat(user,room.id,action,text,id));setError('');if(action==='send')setBody('');}catch(e){setError(e.message);}}
  return <aside className="live-chat"><h2>Room chat</h2>
    {host&&<div><label><input type="checkbox" checked={room.chatEnabled} onChange={e=>onSettings(e.target.checked,slow)}/> Enable chat</label>
      <label>Slow mode seconds <input type="number" min="1" max="300" value={slow} onChange={e=>setSlow(Number(e.target.value))}/></label>
      <button onClick={()=>onSettings(room.chatEnabled,slow)}>Save chat settings</button></div>}
    {!room.chatEnabled?<p>Chat is disabled.</p>:!connected?<p>Join the room to use chat.</p>:<><div className="live-messages">{messages.map(m=><div key={m.id}>
      <strong>{m.displayHandle||'Learner'}</strong><p>{m.body}</p><button onClick={()=>act('report','Inappropriate message',m.id)}>Report</button>
      {host&&<><button onClick={()=>act('hide','',m.id)}>Hide</button>{m.userId!==user.id&&<>
        <button onClick={()=>onModerate('mute',m.userId)}>Mute chat</button><button onClick={()=>onModerate('remove',m.userId)}>Remove</button></>}</>}
    </div>)}</div><form onSubmit={e=>{e.preventDefault();act('send',body);}}>
      <input aria-label="Chat message" maxLength={1000} value={body} onChange={e=>setBody(e.target.value)}/><button disabled={!body.trim()}>Send</button></form></>}
    {error&&<p role="alert">{error}</p>}</aside>;
}

export function LiveRoomPage() {
  const {id}=useParams(),{user}=useAuth(),{openTimer}=useStudyTimer();
  const [room,setRoom]=useState(null),[error,setError]=useState(''),[connection,setConnection]=useState('disconnected');
  const [revision,setRevision]=useState(0),[tick,setTick]=useState(0),[layout,setLayout]=useState('camera');
  const [cameraOn,setCameraOn]=useState(true),[micOn,setMicOn]=useState(true),[devices,setDevices]=useState([]);
  const [camera,setCamera]=useState(''),[mic,setMic]=useState(''),[preview,setPreview]=useState(false);
  const [systemAudio,setSystemAudio]=useState(true),[busy,setBusy]=useState(false),[subjectId,setSubjectId]=useState('');
  const [volume,setVolume]=useState(1);
  const sdk=useRef(null),share=useRef(null),previewStream=useRef(null),previewEl=useRef(null),stage=useRef(null),mounted=useRef(true);
  const host=room?.creatorId===user.id;
  const refresh=()=>listLive(user,{id}).then(rows=>{if(mounted.current)setRoom(rows[0]||null);});
  useEffect(()=>{mounted.current=true;let active=true;
    const load=()=>listLive(user,{id}).then(rows=>{if(active)setRoom(rows[0]||null);}).catch(e=>{if(active)setError(e.message);});
    load();const t=setInterval(load,10000),clock=setInterval(()=>setTick(x=>x+1),1000);
    return()=>{active=false;mounted.current=false;clearInterval(t);clearInterval(clock);
      previewStream.current?.getTracks().forEach(t=>t.stop());share.current?.stop();sdk.current?.disconnect();};
  },[id,user]);
  useEffect(()=>{if(!room)return;let active=true;const day=studyDate();
    getPreparationWorkspace(user.id,day,day).then(data=>{if(active)setSubjectId(data.subjects.find(s=>s.slug===room.subject)?.id||'');}).catch(()=>{});
    return()=>{active=false;};},[user.id,room?.subject]);
  useEffect(()=>{if(preview&&previewEl.current)previewEl.current.srcObject=previewStream.current;},[preview]);
  const stopPreview=()=>{previewStream.current?.getTracks().forEach(t=>t.stop());previewStream.current=null;setPreview(false);};
  async function previewDevices(){try{setError('');stopPreview();
    if(!navigator.mediaDevices?.getUserMedia)throw Error();
    previewStream.current=await navigator.mediaDevices.getUserMedia({video:camera?{deviceId:{exact:camera}}:true,
      audio:mic?{deviceId:{exact:mic}}:true});setPreview(true);
    setDevices(await navigator.mediaDevices.enumerateDevices());
  }catch{setError('Camera or microphone permission was denied or the device is unavailable.');}}
  async function join(){setBusy(true);setError('');let issued=false,stage='authorization';try{
    if(localLive){await liveAction(user,id,host?'host_join':'viewer_join');setConnection('simulation');await refresh();return;}
    const access=await liveAction(user,id,host?'host_join':'viewer_join');issued=true;
    const {Room,RoomEvent}=await import('livekit-client');
    const client=new Room({adaptiveStream:true,dynacast:true});sdk.current=client;
    const update=()=>setRevision(x=>x+1);
    for(const event of [RoomEvent.TrackSubscribed,RoomEvent.TrackUnsubscribed,RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,RoomEvent.ParticipantConnected,RoomEvent.ParticipantDisconnected])client.on(event,update);
    client.on(RoomEvent.Reconnecting,()=>setConnection('reconnecting'));
    client.on(RoomEvent.Reconnected,()=>{setConnection('connected');update();});
    client.on(RoomEvent.Disconnected,()=>{setConnection('disconnected');update();});
    stage='connection';await client.connect(access.url,access.token);await client.startAudio().catch(()=>{});
    setConnection('connected');stopPreview();
    if(host){stage='microphone';await client.localParticipant.setMicrophoneEnabled(micOn,mic?{deviceId:mic}:undefined);
      stage='camera';await client.localParticipant.setCameraEnabled(cameraOn,camera?{deviceId:camera}:undefined);}
    update();await refresh();
  }catch{setError(`Broadcast or viewing ${stage} failed. Check device permissions and LiveKit configuration.`);
    sdk.current?.disconnect();sdk.current=null;setConnection('disconnected');
    if(issued&&host)await liveAction(user,id,'end').catch(()=>{});
  }finally{setBusy(false);}}
  async function changeLayout(next){if(!sdk.current)return;setBusy(true);setError('');try{
    const p=sdk.current.localParticipant;
    if(next==='camera'){await share.current?.stop();share.current=null;await p.setCameraEnabled(cameraOn,camera?{deviceId:camera}:undefined);}
    else {
      if(!share.current){const controller=new ScreenShareController(p,()=>{changeLayout('camera');});
        await controller.capture(camera,systemAudio);share.current=controller;}
      await p.setCameraEnabled(false);await share.current.layout(next);}
    setLayout(next);setRevision(x=>x+1);
  }catch{await share.current?.stop();share.current=null;setLayout('camera');
    await sdk.current?.localParticipant.setCameraEnabled(cameraOn,camera?{deviceId:camera}:undefined).catch(()=>{});
    setError('Screen sharing stopped or permission was denied.');}
  finally{setBusy(false);}}
  async function toggleDevice(kind){try{const p=sdk.current?.localParticipant;if(!p)return;
    if(kind==='mic'){await p.setMicrophoneEnabled(!micOn,mic?{deviceId:mic}:undefined);setMicOn(!micOn);}
    else {await p.setCameraEnabled(!cameraOn,camera?{deviceId:camera}:undefined);setCameraOn(!cameraOn);}
  }catch{setError('Device access failed.');}}
  async function action(name,target=null){try{setError('');await liveAction(user,id,name,target);
    if(name==='end'||name==='cancel'){await share.current?.stop();share.current=null;sdk.current?.disconnect();sdk.current=null;setConnection('disconnected');}
    await refresh();}catch(e){setError(e.message);}}
  async function settings(enabled,slow){try{await chatSettings(user,id,enabled,slow);await refresh();}catch(e){setError(e.message);}}
  async function follow(){try{await followLive(user,room.creatorId,!room.following);await refresh();}catch(e){setError(e.message);}}
  function study(){openTimer({roomId:id,subjectId});}
  if(!room)return <main className="live-page"><p role="status">{error||'Room unavailable or loading.'}</p><Link to="/study-rooms">All rooms</Link></main>;
  const client=sdk.current;
  const participants=client?[client.localParticipant,...client.remoteParticipants.values()]:[];
  const tracks=participants.flatMap(p=>[...p.trackPublications.values()].filter(pub=>pub.track&&!pub.isMuted&&
    !(p===client.localParticipant&&pub.kind==='audio')).map(pub=>({track:pub.track,kind:pub.kind,key:pub.trackSid,source:pub.source})));
  const videoTracks=tracks.filter(t=>t.kind==='video'),audioTracks=tracks.filter(t=>t.kind==='audio');
  return <main className="live-page" data-revision={revision}>
    <div className="live-heading"><Link to="/study-rooms">All rooms</Link><span className="live-badge">{room.status}</span></div>
    <h1>{room.title}</h1><p>{modeName(room.mode)} · {getExamBySlug(room.exam)?.name} · {getSubjectBySlug(room.subject)?.name} · {room.topic}</p>
    <p><Link className="underline" to={'/creators/'+room.handle}>{room.handle}</Link> · {getLanguageByCode(room.language)?.name}
      {!host&&<button onClick={follow}>{room.following?'Unfollow':'Follow'}</button>}</p><p>{room.description}</p>
    {localLive&&<p className="live-notice">Local simulation · No hosted audio or video is transmitted.</p>}
    <div className="live-room-layout"><div>
      <div className="live-stage" ref={stage}>
        {preview&&connection==='disconnected'?<video ref={previewEl} autoPlay muted playsInline/>:
          videoTracks.length?videoTracks.map(t=><MediaTrack key={t.key} track={t.track} kind={t.kind}/>):
          <div><Radio size={30}/><span>{room.status==='scheduled'?timeLabel(room.scheduledAt):connection==='simulation'?'Local simulation':connection}</span></div>}
        {audioTracks.map(t=><MediaTrack key={t.key} track={t.track} kind={t.kind} volume={volume}/>)}
      </div>
      <div className="live-controls"><span>{connection} · {room.status==='live'&&elapsed(room.startedAt)}</span>
        {connection==='connected'&&<span><Users size={15}/> {participants.filter(p=>p.identity.startsWith('viewer:')).length} viewers</span>}
        {connection==='connected'&&<label>Audio <input aria-label="Playback volume" type="range" min="0" max="1" step="0.1" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label>}
        <button onClick={()=>stage.current?.requestFullscreen?.().catch(()=>setError('Fullscreen unavailable.'))}>Fullscreen</button>
        {room.status==='live'&&<button disabled={!subjectId} onClick={study}><Timer size={15}/> Study timer</button>}
      </div>
      {host&&connection==='disconnected'&&['scheduled','starting','live'].includes(room.status)&&!localLive&&<div className="live-device">
        <label>Camera<select value={camera} onChange={e=>setCamera(e.target.value)}><option value="">Default camera</option>
          {devices.filter(d=>d.kind==='videoinput').map(d=><option key={d.deviceId} value={d.deviceId}>{d.label||'Camera'}</option>)}</select></label>
        <label>Microphone<select value={mic} onChange={e=>setMic(e.target.value)}><option value="">Default microphone</option>
          {devices.filter(d=>d.kind==='audioinput').map(d=><option key={d.deviceId} value={d.deviceId}>{d.label||'Microphone'}</option>)}</select></label>
        <label><input type="checkbox" checked={cameraOn} onChange={e=>setCameraOn(e.target.checked)}/> Start with camera</label>
        <label><input type="checkbox" checked={micOn} onChange={e=>setMicOn(e.target.checked)}/> Start with microphone</label>
        <button onClick={previewDevices}>Preview devices</button></div>}
      {connection==='disconnected'&&['scheduled','starting','live'].includes(room.status)&&(host||room.status==='live')&&
        <button disabled={busy} onClick={join}>{host?'Start broadcast':'Join room'}</button>}
      {host&&['connected','reconnecting'].includes(connection)&&<div className="live-controls">
        <button onClick={()=>toggleDevice('camera')} disabled={layout!=='camera'}>{cameraOn?'Camera off':'Camera on'}</button>
        <button onClick={()=>toggleDevice('mic')}>{micOn?'Mute microphone':'Unmute microphone'}</button>
        <label><input type="checkbox" checked={systemAudio} onChange={e=>setSystemAudio(e.target.checked)}/> Share system audio if supported</label>
        <select aria-label="Broadcast layout" value={layout} disabled={busy} onChange={e=>changeLayout(e.target.value)}>
          <option value="camera">Camera only</option><option value="screen">Screen only</option>
          <option value="overlay">Screen with camera overlay</option><option value="side">Screen and camera side-by-side</option></select>
        {layout!=='camera'&&<button onClick={()=>changeLayout('camera')}><Monitor size={15}/> Stop sharing</button>}
      </div>}
      {host&&connection==='connected'&&<details><summary>Manage viewers</summary>
        {participants.filter(p=>p.identity.startsWith('viewer:')).map(p=><p key={p.identity}>
          Viewer <button onClick={()=>action('mute',p.identity.slice(7))}>Mute chat</button>
          <button onClick={()=>action('remove',p.identity.slice(7))}>Remove</button></p>)}
      </details>}
      {host&&room.status==='scheduled'&&<button onClick={()=>action('cancel')}>Cancel room</button>}
      {host&&['starting','live','ending'].includes(room.status)&&<button onClick={()=>action('end')}>End broadcast</button>}
      {!host&&['ended','cancelled','failed'].includes(room.status)&&<p>This room has ended or is unavailable.</p>}
    </div><Chat room={room} host={host} connected={['connected','simulation'].includes(connection)} onModerate={action} onSettings={settings}/></div>
    {error&&<p role="alert">{error}</p>}
  </main>;
}
