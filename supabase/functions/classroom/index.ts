import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { liveGrants } from '../_shared/live-grants.js';
const env=(n:string)=>Deno.env.get(n)||'';
const key=env('LIVEKIT_API_KEY'), secret=env('LIVEKIT_API_SECRET'), url=env('LIVEKIT_URL');
const enc=new TextEncoder(), b64=(b:Uint8Array)=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function token(claims:Record<string,unknown>,ttl=60) {
  const now=Math.floor(Date.now()/1000), data=b64(enc.encode(JSON.stringify({alg:'HS256',typ:'JWT'})))+'.'+
    b64(enc.encode(JSON.stringify({iss:key,nbf:now-5,exp:now+ttl,...claims})));
  const k=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return data+'.'+b64(new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(data))));
}
async function adminCall(method:string,room:string,payload:Record<string,unknown>={}) {
  const jwt=await token({video:{room,roomAdmin:true,...(method==='DeleteRoom'?{roomCreate:true}:{})}});
  const r=await fetch(url.replace(/^wss:/,'https:').replace(/\/$/,'')+'/twirp/livekit.RoomService/'+method,{
    method:'POST',headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},
    body:JSON.stringify({room,...payload}),signal:AbortSignal.timeout(10000)});
  const data=await r.json().catch(()=>null);
  if(!r.ok && !(r.status===404&&data?.code==='not_found')) throw Error('Live service unavailable');
  return data;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
  const origin=env('CROW_APP_ORIGIN'), headers={'Access-Control-Allow-Origin':origin,
    'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-supabase-api-version','Access-Control-Allow-Methods':'POST,OPTIONS',
    'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'};
  const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(!origin||req.headers.get('origin')!==origin)return reply({error:'Origin denied'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({error:'Method denied'},405);
  if(!key||!secret||!/^wss:\/\//.test(url))return reply({error:'Live service not configured'},503);
  try {
    const auth=req.headers.get('authorization')||'';
    if(!auth.startsWith('Bearer '))return reply({error:'Authentication required'},401);
    const admin=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error}=await admin.auth.getUser(auth.slice(7));
    if(error||!user)return reply({error:'Authentication required'},401);
    const {id,action,target}=await req.json();
    if(!uuid.test(id||'')||!['join','document','publish','unpublish','annotate','unannotate','mute','remove','end'].includes(action))
      return reply({error:'Invalid request'},400);
    const caller=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{
      global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
    const access=await caller.rpc('crow_class_access',{p_id:id});
    if(access.error)return reply({error:'Classroom access denied'},403);
    const room='crow-class-'+id;
    if(action!=='join'&&action!=='document'&&access.data!=='teacher')return reply({error:'Teacher access required'},403);
    if(action!=='join'&&action!=='end'&&!uuid.test(target||''))return reply({error:'Invalid participant'},400);
    // Only the verified caller identity is passed to the service-only state transition.
    const control=async()=>{
      const {data,error}=await admin.rpc('crow_class_control',{p_uid:user.id,p_id:id,p_action:action,p_target:target||null});
      if(error||!data)throw Error('Classroom operation denied');return data;
    };
    if(action==='document') {
      const {data:objectKey,error}=await admin.rpc('crow_class_document',{p_uid:user.id,p_id:id,p_document:target});
      if(error||!objectKey)return reply({error:'Document access denied'},403);
      const signed=await admin.storage.from('crow-study-pdfs').createSignedUrl(objectKey,60);
      if(signed.error||!signed.data)return reply({error:'Document unavailable'},403);
      return reply({url:signed.data.signedUrl});
    }
    if(action==='join') {
      const state=await control();
      return reply({url,room,role:state.role,token:await token({sub:'class:'+user.id,
        video:{...liveGrants(room,false),roomJoin:true}},60)});
    }
    if(action==='end') {
      // Confirm teacher and live state before terminating the external room.
      await adminCall('DeleteRoom',room); await control(); return reply({ok:true});
    }
    if(action==='unpublish'||action==='remove'||action==='mute') {
      if(action==='remove') {await control(); await adminCall('RemoveParticipant',room,{identity:'class:'+target});}
      else if(action==='unpublish') {
        await adminCall('UpdateParticipant',room,{identity:'class:'+target,permission:{canSubscribe:true,canPublish:false,canPublishData:false}});
        await control();
      } else {
        const participant=await adminCall('GetParticipant',room,{identity:'class:'+target});
        for(const track of participant?.tracks||[])await adminCall('MutePublishedTrack',room,{identity:'class:'+target,trackSid:track.sid,muted:true});
      }
    } else {
      await control();
      if(action==='publish')await adminCall('UpdateParticipant',room,{identity:'class:'+target,permission:{
        canSubscribe:true,canPublish:true,canPublishData:false,canPublishSources:['CAMERA','MICROPHONE','SCREEN_SHARE','SCREEN_SHARE_AUDIO']}});
    }
    return reply({ok:true});
  } catch {return reply({error:'Classroom operation denied or live service unavailable'},403);}
});
