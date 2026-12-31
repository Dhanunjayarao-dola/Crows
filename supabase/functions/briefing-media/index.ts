import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { videoStorage } from '../_shared/video-storage.js';
import { briefingUploadLimit } from '../_shared/upload-limits.js';

const env=(name:string)=>Deno.env.get(name)??'';
const origin=env('CROW_APP_ORIGIN');
const r2={account:env('R2_ACCOUNT_ID'),bucket:env('R2_BUCKET'),
  access:env('R2_ACCESS_KEY_ID'),secret:env('R2_SECRET_ACCESS_KEY')};
const server=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{
  auth:{persistSession:false,autoRefreshToken:false}
});
const store=(provider='supabase')=>videoStorage({provider,client:server,
  bucket:env('CROW_VIDEO_BUCKET')||'crow-briefings',r2});

Deno.serve(async req=>{
  const cors={'Access-Control-Allow-Origin':origin,'Vary':'Origin',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-supabase-api-version, x-retry-count',
    'Access-Control-Allow-Methods':'POST, OPTIONS'};
  const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{
    status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(!origin||req.headers.get('origin')!==origin) return reply({error:'Origin denied'},403);
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST') return reply({error:'Method denied'},405);
  const auth=req.headers.get('authorization')||'';
  if(!auth.startsWith('Bearer ')) return reply({error:'Authentication required'},401);
  try {
    const client=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{
      global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error:authError}=await client.auth.getUser(auth.slice(7));
    if(authError||!user) return reply({error:'Authentication required'},401);
    const body=await req.json();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id||''))
      return reply({error:'Invalid request'},400);
    if(body.action==='upload') {
      if(env('CROW_BRIEFING_UPLOADS_ENABLED')!=='true')
        return reply({error:'Video uploads are not currently available'},503);
      if(!Number.isSafeInteger(body.size)||body.size<1||body.size>briefingUploadLimit(env('CROW_BRIEFING_MAX_UPLOAD_BYTES'))||
        !['video/mp4','video/webm','video/quicktime'].includes(body.type))
        return reply({error:'Invalid video'},400);
      const {data:key,error}=await client.rpc('crow_briefing_reserve',{
        item_id:body.id,byte_size:body.size,content_type:body.type});
      if(error?.code==='P0001') return reply({error:'Video upload quota or rate limit reached'},429);
      if(error||!key) return reply({error:'Upload denied'},403);
      return reply(await store().upload(key));
    }
    if(body.action==='play') {
      const {data,error}=await client.rpc('crow_briefing_ticket',{item_id:body.id});
      if(error?.code==='P0001') return reply({error:'Playback rate limit reached'},429);
      if(error||!data||!data.media_key) return reply({error:'Media unavailable'},403);
      const media=store(data.provider);
      const sign=async(key:string|null)=>key?await media.sign('GET',key):null;
      return reply({video:await sign(data.media_key),poster:await sign(data.thumbnail_key),
        captions:await sign(data.captions_key)});
    }
    return reply({error:'Unknown action'},400);
  } catch { return reply({error:'Media service unavailable'},503); }
});
