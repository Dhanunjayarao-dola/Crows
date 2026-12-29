import { isDevelopment, isSupabaseConfigured, supabase } from '../supabase';
import { rpc, normalize } from '../database';

export const LIVE_MODES = [
  ['silent','Silent Study'], ['concept','Concept Explanation'], ['pyq','PYQ Discussion'],
  ['revision','Revision Session'], ['discussion','Preparation Discussion'],
];
export const modeName = mode => LIVE_MODES.find(([key])=>key===mode)?.[1] || mode;
export function rankLive(rooms,user) {
  const score=r=>(user?.targetExamSlugs?.includes(r.exam)?2:0)+(user?.targetSubjectSlugs?.includes(r.subject)?2:0)+
    (user?.preferredLanguages?.includes(r.language)?1:0);
  return [...rooms].sort((a,b)=>Number(b.status==='live')-Number(a.status==='live')||score(b)-score(a));
}
export const localLive = isDevelopment && !isSupabaseConfigured;
const key='crow_live_development_v1';
const read=()=>JSON.parse(localStorage.getItem(key)||'{"rooms":[],"messages":[],"follows":[],"moderation":[]}');
const write=db=>localStorage.setItem(key,JSON.stringify(db));
function active(user) { if(!user?.id || (user.accountStatus && user.accountStatus!=='active')) throw Error('Account unavailable.'); }
function roomFor(db,id) { const r=db.rooms.find(x=>x.id===id); if(!r) throw Error('Room unavailable.'); return r; }
export function validateRoom(p) {
  if(!p.title?.trim()||p.title.trim().length<3||p.title.trim().length>140||!p.exam||!p.subject||!p.topic?.trim()||
    !p.language||!LIVE_MODES.some(([m])=>m===p.mode)) throw Error('Complete the room details.');
  if(p.thumbnailUrl && !/^https:\/\/[^\s]+$/.test(p.thumbnailUrl)) throw Error('Use an HTTPS thumbnail URL.');
  if(p.scheduledAt && (!Number.isFinite(Date.parse(p.scheduledAt))||Date.parse(p.scheduledAt)<=Date.now()))
    throw Error('Choose a future start time.');
}
export async function listLive(user,{id=null,own=false}={}) {
  if(!localLive) return rpc('crow_live_list',{item_id:id,own_only:own});
  active(user); const db=read(); return db.rooms.filter(r=>(!id||r.id===id)&&(own?r.creatorId===user.id:
    ['scheduled','live'].includes(r.status)||(id&&r.creatorId===user.id))).map(r=>({...r,following:db.follows.some(f=>f.userId===user.id&&f.creatorId===r.creatorId)}));
}
export async function createLive(user,payload) {
  validateRoom(payload);
  if(!localLive) return rpc('crow_live_create',{payload});
  active(user); if(!user.roles?.includes('individual_creator')) throw Error('Creator access required.');
  const db=read(), id=crypto.randomUUID(); db.rooms.unshift({...payload,id,creatorId:user.id,
    handle:user.displayHandle||'development-creator',status:'scheduled',chatEnabled:payload.chatEnabled??payload.mode!=='silent',
    slowSeconds:payload.slowSeconds||3,fixture:true}); write(db); return id;
}
export async function liveAction(user,id,action,target=null) {
  if(!localLive) {
    const {data,error}=await supabase.functions.invoke('live-room',{body:{id,action,target}});
    if(error||!data) {
      const detail=await error?.context?.json?.().catch(()=>null);
      if(detail?.error==='Live service room management failed' && Number.isInteger(detail.upstreamStatus))
        throw Error(`LiveKit room management returned HTTP ${detail.upstreamStatus}.`);
      throw Error('Live service unavailable or access denied.');
    } return data;
  }
  active(user); const db=read(), r=roomFor(db,id);
  if(action==='viewer_join' && r.status==='live' && !db.moderation?.some(m=>m.roomId===id&&m.userId===user.id&&m.removed)) return {fixture:true};
  if(r.creatorId!==user.id) throw Error('Host access required.');
  if(action==='host_join'&&['scheduled','live'].includes(r.status)) {r.status='live';r.startedAt=new Date().toISOString();}
  else if(action==='end'&&r.status==='live') r.status='ended';
  else if(action==='cancel'&&r.status==='scheduled') r.status='cancelled';
  else if(['mute','remove'].includes(action)&&r.status==='live'&&target&&target!==user.id) {
    db.moderation??=[]; const m=db.moderation.find(x=>x.roomId===id&&x.userId===target)||{roomId:id,userId:target};
    m.muted=true;m.removed=m.removed||action==='remove';db.moderation=db.moderation.filter(x=>x!==m&&!(x.roomId===id&&x.userId===target));db.moderation.push(m);
  }
  else throw Error('Room action unavailable.');
  write(db); return {fixture:true};
}
export async function liveChat(user,id,action='list',body='',messageId=null) {
  if(!localLive) return rpc('crow_live_chat',{room_id:id,action,body,message_id:messageId});
  active(user); const db=read(), r=roomFor(db,id);
  const moderation=db.moderation?.find(m=>m.roomId===id&&m.userId===user.id);
  if(r.status!=='live'||!r.chatEnabled||moderation?.removed) throw Error('Chat unavailable.');
  if(action==='send') {
    if(moderation?.muted||!body.trim()||body.length>1000||db.messages.some(m=>m.roomId===id&&m.userId===user.id&&Date.now()-Date.parse(m.createdAt)<r.slowSeconds*1000))
      throw Error('Message blocked or slow mode active.');
    db.messages.push({id:crypto.randomUUID(),roomId:id,userId:user.id,body:body.trim(),createdAt:new Date().toISOString()});
  } else if(action==='hide') {
    if(r.creatorId!==user.id) throw Error('Host access required.');
    const m=db.messages.find(m=>m.id===messageId&&m.roomId===id); if(m)m.hidden=true;
  } else if(action==='report') { if(!db.messages.some(m=>m.id===messageId&&m.roomId===id)) throw Error('Message unavailable.'); }
  else if(action!=='list') throw Error('Invalid action.');
  write(db); return db.messages.filter(m=>m.roomId===id&&!m.hidden);
}
export async function followLive(user,creatorId,following) {
  if(!localLive) return rpc('crow_live_follow',{creator_id:creatorId,following});
  active(user); if(user.id===creatorId) throw Error('Cannot follow yourself.');
  const db=read(); db.follows=db.follows.filter(x=>!(x.userId===user.id&&x.creatorId===creatorId));
  if(following) db.follows.push({userId:user.id,creatorId}); write(db);
}
export async function chatSettings(user,id,enabled,slow) {
  if(!localLive) return rpc('crow_live_chat_settings',{room_id:id,enabled,slow});
  active(user); const db=read(),r=roomFor(db,id); if(r.creatorId!==user.id||slow<1||slow>300) throw Error('Access denied.');
  r.chatEnabled=enabled;r.slowSeconds=slow;write(db);
}
