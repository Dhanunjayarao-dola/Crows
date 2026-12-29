import { describe,it,expect } from 'vitest';
import { mkdtemp,writeFile,readFile,readdir,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mediaChildEnv } from '../../scripts/transcode-briefing.mjs';
import { brokerRequest,runScopedJob } from '../../scripts/process-briefings.mjs';
import { createWorkerTemp,recoverWorkerTemps } from '../../scripts/worker-temp.mjs';
import { readBounded,validAssetBytes,tokenHash } from '../../supabase/functions/_shared/worker-protocol.js';
const exec=promisify(execFile);
const job='00000000-0000-4000-8000-000000000001';
const token='a'.repeat(64);
const endpoint='https://afasykrqtgkhqofdmcpp.supabase.co/functions/v1/briefing-worker';

describe('scoped briefing worker',()=>{
  it('passes only allowed environment names to real child processes',async()=>{
    const env=mediaChildEnv({...process.env,SUPABASE_SERVICE_ROLE_KEY:'secret',
      DATABASE_URL:'secret',JWT_SECRET:'secret',CROW_WORKER_TOKEN:token,NODE_OPTIONS:'secret'});
    const {stdout}=await exec(process.execPath,['-e',
      'console.log(JSON.stringify(Object.keys(process.env)))'],{env});
    const names=JSON.parse(stdout).map(x=>x.toUpperCase());
    for(const name of ['SUPABASE_SERVICE_ROLE_KEY','DATABASE_URL','JWT_SECRET','CROW_WORKER_TOKEN','NODE_OPTIONS'])
      expect(names).not.toContain(name);
  });
  it('rejects invalid endpoints, job IDs and tokens before network use',()=>{
    expect(()=>brokerRequest({endpoint:'https://example.com',job,token})).toThrow();
    expect(()=>brokerRequest({endpoint,job:'other',token})).toThrow();
    expect(()=>brokerRequest({endpoint,job,token:'bad'})).toThrow();
    expect(()=>brokerRequest({endpoint:endpoint+'?redirect=x',job,token})).toThrow();
  });
  it('bounds bodies and validates asset signatures',async()=>{
    await expect(readBounded(new Response('12345').body,4)).rejects.toThrow();
    expect(validAssetBytes('poster',new Uint8Array([255,216,255]))).toBe(true);
    expect(validAssetBytes('video',new Uint8Array([1,2,3]))).toBe(false);
    expect(await tokenHash(token)).toMatch(/^[0-9a-f]{64}$/);
  });
  it('cleans temporary files after success, failure and interruption',async()=>{
    const root=await mkdtemp(join(tmpdir(),'crow-worker-check-'));
    try {
      for(const failure of ['none','transcode','abort']) {
        const calls=[];
        const controller=new AbortController();
        const request=async(action,options={})=>{
          calls.push({action,options});
          if(action==='start') return Response.json({captions:null});
          if(action==='source') return new Response('input');
          return Response.json({ok:true});
        };
        const transcode=async(input,dir)=>{
          if(failure==='abort') {controller.abort();throw new Error('aborted');}
          if(failure==='transcode') throw new Error('failed');
          const video=join(dir,'video'),poster=join(dir,'poster');
          await writeFile(video,await readFile(input));await writeFile(poster,'poster');
          return {video,poster,duration:2};
        };
        const ok=await runScopedJob({request,transcode,makeTemp:()=>createWorkerTemp(root),signal:controller.signal});
        expect(ok).toBe(failure==='none');
        expect(JSON.parse(calls.at(-1).options.body).success).toBe(failure==='none');
        expect(await readdir(root)).toEqual([]);
      }
    } finally {await rm(root,{recursive:true,force:true});}
  });
  it('does not undo a completion when its response is lost',async()=>{
    const actions=[];
    const root=await mkdtemp(join(tmpdir(),'crow-worker-check-'));
    try {
      const request=async(action)=>{
        actions.push(action);
        if(action==='start') return Response.json({});
        if(action==='source') return new Response('input');
        if(action==='finish') throw new Error('lost response');
        return Response.json({});
      };
      const transcode=async(_input,dir)=>{
        const video=join(dir,'v'),poster=join(dir,'p');
        await writeFile(video,'v');await writeFile(poster,'p');return {video,poster,duration:2};
      };
      expect(await runScopedJob({request,transcode,makeTemp:()=>createWorkerTemp(root)})).toBe(false);
      expect(actions.filter(a=>a==='finish')).toHaveLength(1);
      expect(await readdir(root)).toEqual([]);
    } finally {await rm(root,{recursive:true,force:true});}
  });
  it('recovers only marked old directories whose owner is gone',async()=>{
    const root=await mkdtemp(join(tmpdir(),'crow-worker-check-'));
    try {
      const temp=await createWorkerTemp(root);
      await writeFile(join(root,'unrelated.txt'),'keep');
      expect(await recoverWorkerTemps(root,{now:Date.now()+90000000,alive:()=>true})).toBe(0);
      expect(await recoverWorkerTemps(root,{now:Date.now()+90000000,alive:()=>false})).toBe(1);
      expect(await readdir(root)).toEqual(['unrelated.txt']);
      await temp.cleanup();
    } finally {await rm(root,{recursive:true,force:true});}
  });
});
