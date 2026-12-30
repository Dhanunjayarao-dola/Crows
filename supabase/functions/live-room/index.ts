import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { liveGrants } from '../_shared/live-grants.js';
import { prepareHostOperation } from '../_shared/live-room-access.js';

const env=(name:string)=>Deno.env.get(name)||'';
const key=env('LIVEKIT_API_KEY'), secret=env('LIVEKIT_API_SECRET'), url=env('LIVEKIT_URL');
const encoder=new TextEncoder();
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const signingKey=()=>crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
async function token(claims:Record<string,unknown>,ttl=120) {
  const now=Math.floor(Date.now()/1000);
  const data=b64(encoder.encode(JSON.stringify({alg:'HS256',typ:'JWT'})))+'.'+
    b64(encoder.encode(JSON.stringify({iss:key,nbf:now-5,exp:now+ttl,...claims})));
  return data+'.'+b64(new Uint8Array(await crypto.subtle.sign('HMAC',await signingKey(),encoder.encode(data))));
}
function rejectWebhook(reason:string) {
  console.warn('live_webhook_rejected',{reason});
  return false;
}
async function verifyWebhook(raw:string, authorization:string) {
  const parts=authorization.replace(/^Bearer\s+/i,'').split('.');
  if(parts.length!==3) return rejectWebhook('missing_or_malformed');
  let header,claims;
  try {header=JSON.parse(new TextDecoder().decode(decode(parts[0])));claims=JSON.parse(new TextDecoder().decode(decode(parts[1])));}
  catch {return rejectWebhook('malformed');}
  if(header.alg!=='HS256') return rejectWebhook('algorithm');
  if(claims.iss!==key) return rejectWebhook('issuer');
  if(!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000||(claims.nbf && claims.nbf>Date.now()/1000+5)) return rejectWebhook('time');
  try {
    if(!await crypto.subtle.verify('HMAC',await signingKey(),decode(parts[2]),encoder.encode(parts[0]+'.'+parts[1]))) return rejectWebhook('signature');
  } catch {return rejectWebhook('signature');}
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(raw)));
  return claims.sha256===btoa(String.fromCharCode(...hash))||rejectWebhook('body_hash');
}
const admin=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
async function control(uid:string|null,id:string,action:string,target:string|null=null) {
  const {data,error}=await admin.rpc('crow_live_control',{uid,room_id:id,action,target});
  if(error||!data) throw Error('Room operation denied'); return data;
}
async function eventControl(event:any,id:string,action:string,target:string|null=null) {
  const {error}=await admin.rpc('crow_live_event',{p_event_id:event.id,p_event_time:Number(event.createdAt),
    p_room_id:id,p_action:action,p_target:target});
  if(error) throw Error('Event rejected');
}
async function roomAdmin(method:string,room:string,identity?:string,extra:Record<string,unknown>={}) {
  const jwt=await token({video:{room,roomAdmin:true,...(method==='DeleteRoom'?{roomCreate:true}:{})}},60);
  const response=await fetch(url.replace(/^wss:/,'https:').replace(/^ws:/,'http:').replace(/\/$/,'')+'/twirp/livekit.RoomService/'+method,{
    method:'POST',headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},
    body:JSON.stringify(identity?{room,identity,...extra}:{room,...extra}),signal:AbortSignal.timeout(10000)});
  if(!response.ok) {
    const error=await response.json().catch(()=>null);
    if(response.status!==404||error?.code!=='not_found') {
      // Never log request headers, tokens, credentials or the upstream response body.
      console.warn('live_room_admin_failed', {method,status:response.status});
      throw Object.assign(Error('Live service unavailable'),{upstreamStatus:response.status});
    }
  } else await response.body?.cancel();
}
async function prepareHost(auth:string,uid:string,id:string) {
  // The caller's JWT keeps the existing account and ownership checks in the RPC.
  const caller=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{
    global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  return await prepareHostOperation({uid,id,probe:roomAdmin,listOwnRoom:async (roomId:string)=>{
    const {data,error}=await caller.rpc('crow_live_list',{item_id:roomId,own_only:true});
    if(error) throw Error('Host access required');
    return data?.[0]||null;
  }});
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
  const origin=env('CROW_APP_ORIGIN');
  const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-supabase-api-version',
    'Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'};
  const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(!key||!secret||!/^wss:\/\//.test(url)) return reply({error:'Live service not configured'},503);
  if(req.method!=='POST'&&req.method!=='OPTIONS') return reply({error:'Method denied'},405);
  try {
    if(new URL(req.url).pathname.endsWith('/webhook')) {
      if(req.method!=='POST') return reply({error:'Denied'},403);
      const raw=await req.text();
      if(raw.length>100000||!await verifyWebhook(raw,req.headers.get('authorization')||'')) return reply({error:'Invalid webhook'},403);
      const event=JSON.parse(raw), room=event.room?.name||'', id=room.replace(/^crow-live-/,'');
      if(room.startsWith('crow-class-')) {
        const classId=room.slice('crow-class-'.length), participant=event.participant?.identity||'',
          uid=participant.startsWith('class:')?participant.slice(6):'';
        if(!uuid.test(classId)) return reply({ok:true});
        if(['participant_joined','participant_left'].includes(event.event)) {
          if(!uuid.test(uid)) {if(event.event==='participant_joined') await roomAdmin('RemoveParticipant',room,participant);}
          else {
            const {error}=await admin.rpc('crow_class_event',{p_event:event.id,p_time:Number(event.createdAt),
              p_id:classId,p_user:uid,p_join:event.event==='participant_joined'});
            if(error) {
              if(event.event==='participant_joined') await roomAdmin('RemoveParticipant',room,participant);
              else throw Error('Class event rejected');
            } else if(event.event==='participant_joined') {
              const {data:allowed,error:permissionError}=await admin.rpc('crow_class_media_allowed',{p_id:classId,p_user:uid});
              if(permissionError) {await roomAdmin('RemoveParticipant',room,participant);throw Error('Class permission unavailable');}
              if(allowed) await roomAdmin('UpdateParticipant',room,participant,{permission:{canSubscribe:true,canPublish:true,
                canPublishData:false,canPublishSources:['CAMERA','MICROPHONE','SCREEN_SHARE','SCREEN_SHARE_AUDIO']}});
            }
          }
        }
        return reply({ok:true});
      }
      if(!room.startsWith('crow-live-')||!uuid.test(id)) return reply({ok:true});
      const identity=event.participant?.identity||'', host=identity.startsWith('host:')?identity.slice(5):'';
      if(event.event==='participant_joined') {
        const viewer=identity.startsWith('viewer:')?identity.slice(7):'';
        if(uuid.test(host)||uuid.test(viewer)) {
          try {await eventControl(event,id,host?'host_connected':'viewer_connected',host||viewer);}
          catch {await roomAdmin('RemoveParticipant',room,identity);}
        } else await roomAdmin('RemoveParticipant',room,identity);
      }
      if(event.event==='participant_left') {
        const viewer=identity.startsWith('viewer:')?identity.slice(7):'';
        if(uuid.test(host)) await eventControl(event,id,'host_left',host);
        else if(uuid.test(viewer)) await eventControl(event,id,'viewer_left',viewer);
      }
      if(event.event==='room_finished') await eventControl(event,id,'room_finished');
      return reply({ok:true});
    }
    if(!origin||req.headers.get('origin')!==origin) return reply({error:'Origin denied'},403);
    if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
    const auth=req.headers.get('authorization')||'';
    if(!auth.startsWith('Bearer ')) return reply({error:'Authentication required'},401);
    const {data:{user},error}=await admin.auth.getUser(auth.slice(7));
    if(error||!user) return reply({error:'Authentication required'},401);
    const body=await req.json(), id=body.id, action=body.action;
    if(!uuid.test(id||'')||!['host_join','viewer_join','end','cancel','mute','remove'].includes(action)) return reply({error:'Invalid request'},400);
    // Do not enter starting/ending when LiveKit rejects the backend credentials.
    if(action==='host_join'||action==='end') await prepareHost(auth,user.id,id);
    if(action==='end') {
      const room=await control(user.id,id,'begin_end');
      await roomAdmin('DeleteRoom',room.roomName); await control(null,id,'finish_end'); return reply({ok:true});
    }
    if(action==='cancel') { await control(user.id,id,'cancel'); return reply({ok:true}); }
    if(action==='mute'||action==='remove') {
      if(!uuid.test(body.target||'')) return reply({error:'Invalid participant'},400);
      const room=await control(user.id,id,action,body.target);
      if(action==='remove') await roomAdmin('RemoveParticipant',room.roomName,'viewer:'+body.target);
      return reply({ok:true});
    }
    const room=await control(user.id,id,action), host=action==='host_join';
    const access=await token({sub:(host?'host:':'viewer:')+user.id,video:liveGrants(room.roomName,host)});
    return reply({url,token:access,roomName:room.roomName});
  } catch (error) {
    if(error instanceof Error && 'upstreamStatus' in error)
      return reply({error:'Live service room management failed',upstreamStatus:error.upstreamStatus},502);
    return reply({error:'Room operation denied or live service unavailable'},403);
  }
});
