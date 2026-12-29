// One job only. The laptop receives an opaque, expiring capability, never a
// Supabase key. The broker owns all database and Storage privileges.
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { transcodeBriefing } from './transcode-briefing.mjs';
import { createWorkerTemp,recoverWorkerTemps } from './worker-temp.mjs';
import { UUID,TOKEN,ASSETS,readBounded } from '../supabase/functions/_shared/worker-protocol.js';

export async function runScopedJob({request,transcode=transcodeBriefing,makeTemp=createWorkerTemp,signal}) {
  let started=false,finishing=false,temp;
  try {
    const info=await (await request('start',{},signal)).json();
    started=true;
    const source=await readBounded((await request('source',{},signal)).body,100*1024*1024);
    temp=await makeTemp();
    const input=join(temp.dir,'input');
    await writeFile(input,source);
    const result=await transcode(input,temp.dir,{signal});
    const captions=typeof info.captions==='string' && /^WEBVTT(?:\r?\n|$)/.test(info.captions);
    await request('upload',{asset:'video',body:await readFile(result.video)},signal);
    await request('upload',{asset:'poster',body:await readFile(result.poster)},signal);
    if(captions) await request('upload',{asset:'captions',body:new TextEncoder().encode(info.captions)},signal);
    finishing=true;
    await request('finish',{body:JSON.stringify({seconds:Math.ceil(result.duration),success:true,captions})},signal);
    return true;
  } catch {
    // A lost completion response may have committed. Never undo it.
    if(started&&!finishing) {
      try {
        await request('finish',{body:JSON.stringify({seconds:0,success:false,captions:false})},AbortSignal.timeout(10000));
      } catch { /* Lease expires; an operator can issue a replacement. */ }
    }
    return false;
  } finally { if(temp) await temp.cleanup(); }
}

export function brokerRequest({endpoint,job,token,fetcher=fetch}) {
  const target=new URL(endpoint);
  if(target.protocol!=='https:'||target.username||target.password||target.port||! /^[a-z0-9]{20}\.supabase\.co$/.test(target.hostname)||
    target.pathname!=='/functions/v1/briefing-worker'||target.search||target.hash||
    !UUID.test(job)||!TOKEN.test(token)) throw new Error('Invalid worker configuration');
  return async(action,{asset,body}={},signal)=>{
    if(!['start','source','upload','finish'].includes(action)||
      (action==='upload'&&!Object.hasOwn(ASSETS,asset))) throw new Error('Invalid action');
    const headers={'x-crow-job-id':job,'x-crow-worker-token':token,'x-crow-action':action};
    if(action==='upload') {headers['x-crow-asset']=asset;headers['content-type']=ASSETS[asset].type;}
    if(action==='finish') headers['content-type']='application/json';
    const response=await fetcher(target,{method:action==='upload'?'PUT':'POST',headers,body,
      redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(60000)]):AbortSignal.timeout(60000)});
    if(!response.ok) throw new Error('Broker request rejected');
    return response;
  };
}

async function main() {
  const job=process.argv[2]||process.env.CROW_JOB_ID;
  const endpoint=process.argv[3]||process.env.CROW_WORKER_ENDPOINT, token=process.env.CROW_WORKER_TOKEN;
  if(process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.DATABASE_URL||process.env.SUPABASE_DB_PASSWORD)
    throw new Error('Privileged credentials must not be present');
  const request=brokerRequest({endpoint,job,token});
  const controller=new AbortController();
  const stop=()=>controller.abort();
  process.once('SIGINT',stop);process.once('SIGTERM',stop);
  const timer=setTimeout(stop,360000);
  try {
    await recoverWorkerTemps();
    const ok=await runScopedJob({request,signal:controller.signal});
    console.log(ok?'Job completed.':'Job failed or was interrupted. Check broker state before retrying.');
    if(!ok) process.exitCode=1;
  } finally {
    clearTimeout(timer);process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);
    delete process.env.CROW_WORKER_TOKEN;
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(()=>{console.error('Worker configuration or execution failed.');process.exitCode=1;});
