import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { UUID,TOKEN,ASSETS,tokenHash,readBounded,validAssetBytes } from '../_shared/worker-protocol.js';
import { validMediaKey } from '../_shared/video-storage.js';

// Deploy with JWT gateway verification disabled. The opaque capability is
// verified by the service-only database functions on every operation.
const url=Deno.env.get('SUPABASE_URL')??'';
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
const server=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const bucket='crow-briefings';
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{
  status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});

Deno.serve(async req=>{
  if(req.headers.has('origin')) return reply({error:'Denied'},403);
  const job=req.headers.get('x-crow-job-id')??'';
  const capability=req.headers.get('x-crow-worker-token')??'';
  const action=req.headers.get('x-crow-action')??'';
  const asset=req.headers.get('x-crow-asset')??'';
  if(!UUID.test(job)||!TOKEN.test(capability)) return reply({error:'Denied'},403);
  try {
    const hash=await tokenHash(capability);
    if(action==='finish' && req.method==='POST') {
      const bytes=await readBounded(req.body,1024);
      const body=JSON.parse(new TextDecoder().decode(bytes));
      if(typeof body.success!=='boolean'||typeof body.captions!=='boolean'||
        !Number.isInteger(body.seconds)||body.seconds<0||body.seconds>120)
        return reply({error:'Invalid request'},400);
      const {data,error}=await server.rpc('crow_worker_finish',{job,token:hash,
        seconds:body.seconds,success:body.success,captions:body.captions});
      return error||!data?reply({error:'Denied'},403):reply({ok:true});
    }
    if(!((req.method==='POST'&&(action==='start'||action==='source'))||
      (req.method==='PUT'&&action==='upload'&&Object.hasOwn(ASSETS,asset))))
      return reply({error:'Invalid request'},400);
    const {data,error}=await server.rpc('crow_worker_authorize',{job,token:hash,action,asset:asset||null});
    if(error||!data) return reply({error:'Denied'},403);
    if(action==='start') return reply({captions:data.captions??null});
    if(action==='source') {
      if(!validMediaKey(data.key)) return reply({error:'Denied'},403);
      const path=data.key.split('/').map(encodeURIComponent).join('/');
      const source=await fetch(url+'/storage/v1/object/authenticated/'+bucket+'/'+path,{
        headers:{apikey:key,Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(60000)});
      if(!source.ok||!source.body) return reply({error:'Source unavailable'},502);
      const length=Number(source.headers.get('content-length'));
      if(length>104857600) {await source.body.cancel();return reply({error:'Source too large'},413);}
      return new Response(source.body,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store'}});
    }
    const spec=ASSETS[asset as keyof typeof ASSETS];
    if(req.headers.get('content-type')?.split(';')[0]!==spec.type||!validMediaKey(data.key))
      return reply({error:'Invalid asset'},400);
    const length=Number(req.headers.get('content-length'));
    if(length>spec.limit) return reply({error:'Asset too large'},413);
    const bytes=await readBounded(req.body,spec.limit);
    if(!validAssetBytes(asset,bytes)) return reply({error:'Invalid asset'},400);
    const result=await server.storage.from(bucket).upload(data.key,bytes,{
      contentType:spec.type,upsert:false,cacheControl:'0'});
    return result.error?reply({error:'Upload unavailable'},409):reply({ok:true});
  } catch { return reply({error:'Request unavailable'},503); }
});
