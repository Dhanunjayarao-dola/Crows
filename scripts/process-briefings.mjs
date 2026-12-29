// Run on a trusted worker with FFmpeg/ffprobe. Never run in the browser.
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { videoStorage } from '../supabase/functions/_shared/video-storage.js';
import { validMediaKey } from '../supabase/functions/_shared/video-storage.js';
import { createClient } from '@supabase/supabase-js';
import { transcodeBriefing } from './transcode-briefing.mjs';
const env=process.env;
const storage={account:env.R2_ACCOUNT_ID,bucket:env.R2_BUCKET,access:env.R2_ACCESS_KEY_ID,secret:env.R2_SECRET_ACCESS_KEY};
if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)
  throw new Error('Trusted worker configuration is required.');
const server=createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{
  auth:{persistSession:false,autoRefreshToken:false}});
const files=server.storage.from(env.CROW_VIDEO_BUCKET||'crow-briefings');
const mediaStore=videoStorage({provider:'r2',r2:storage});
async function rpc(name,args={}) {
  const response=await fetch(env.SUPABASE_URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{
    apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'},body:JSON.stringify(args)});
  if(!response.ok) throw new Error('Worker database operation failed');
  return response.json();
}
async function object(provider,method,key,body) {
  if(!validMediaKey(key)) throw new Error('Invalid object key');
  if(provider==='r2') {
    const response=await fetch(await mediaStore.sign(method,key),{method,body});
    if(!response.ok) throw new Error('Worker storage operation failed');
    return response;
  }
  if(provider!=='supabase') throw new Error('Unknown storage provider');
  if(method==='GET') {
    const {data,error}=await files.download(key);
    if(error||!data) throw new Error('Storage download failed');
    return new Response(data.stream(),{headers:{'content-length':String(data.size)}});
  }
  if(method==='PUT') {
    const contentType=key.endsWith('.mp4')?'video/mp4':key.endsWith('.jpg')?'image/jpeg':'text/vtt';
    const {error}=await files.upload(key,body,{contentType,upsert:false,cacheControl:'0'});
    if(error) throw new Error('Storage upload failed');
    return new Response(null,{status:200});
  }
  if(method==='DELETE') {
    const {error}=await files.remove([key]);
    if(error) throw new Error('Storage removal failed');
    return new Response(null,{status:200});
  }
  throw new Error('Unknown storage operation');
}
async function processOne() {
  const job=await rpc('crow_briefing_claim');
  if(!job) return false;
  const prefix='processed/'+job.id+'/'+job.lease_token;
  const dir=await mkdtemp(join(tmpdir(),'crow-video-'));
  let completed=false;
  const provider=job.storage_provider;
  const written=[];
  try {
    const response=await object(provider,'GET',job.upload_key);
    if(Number(response.headers.get('content-length'))>100*1024*1024) throw new Error('Size limit');
    let size=0; const chunks=[];
    for await(const chunk of response.body) {
      size+=chunk.length;
      if(size>100*1024*1024) throw new Error('Size limit');
      chunks.push(chunk);
    }
    const input=join(dir,'input');
    await writeFile(input,Buffer.concat(chunks));
    const {video,poster,duration}=await transcodeBriefing(input,dir);
    const put=async(key,body)=>{await object(provider,'PUT',key,body);written.push(key);};
    await put(prefix+'/video.mp4',await readFile(video));
    await put(prefix+'/poster.jpg',await readFile(poster));
    const captions=typeof job.captions_text==='string' && /^WEBVTT(?:\r?\n|$)/.test(job.captions_text);
    if(captions) await put(prefix+'/captions.vtt',job.captions_text);
    completed=await rpc('crow_briefing_finish',{item_id:job.id,token:job.lease_token,seconds:Math.ceil(duration),prefix,captions,success:true});
    // Supabase upload capabilities last two hours. Retain the source until
    // expiry so a previously issued URL cannot recreate a deleted object.
  } catch {
    if(!completed) for(const key of written) await object(provider,'DELETE',key).catch(()=>{});
    if(!completed) await rpc('crow_briefing_finish',{item_id:job.id,token:job.lease_token,seconds:0,prefix,captions:false,success:false}).catch(()=>{});
    console.error('Video processing failed for job',job.id);
  } finally { await rm(dir,{recursive:true,force:true}); }
  return true;
}
do {
  try { await processOne(); } catch { console.error('Worker unavailable'); }
  if(process.argv.includes('--once')) break;
  await sleep(5000);
} while(true);
