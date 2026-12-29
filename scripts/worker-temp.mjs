import { mkdir, mkdtemp, writeFile, readFile, lstat, readdir, rm } from 'node:fs/promises';
import { join,dirname,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const tempRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../.local-tools/worker-tmp');
const marker='.crow-worker.json';
export async function createWorkerTemp(root=tempRoot) {
  await mkdir(root,{recursive:true,mode:0o700});
  if(!(await lstat(root)).isDirectory() || (await lstat(root)).isSymbolicLink())
    throw new Error('Unsafe temporary directory');
  const dir=await mkdtemp(join(root,'crow-worker-'));
  try { await writeFile(join(dir,marker),JSON.stringify({pid:process.pid,created:Date.now(),kind:'crow-worker-v1'}),{flag:'wx',mode:0o600}); }
  catch(error) {await rm(dir,{recursive:true,force:true});throw error;}
  return {dir,cleanup:()=>rm(dir,{recursive:true,force:true})};
}
export async function recoverWorkerTemps(root=tempRoot,{now=Date.now(),alive=pid=>{
  try {process.kill(pid,0);return true;} catch(error) {return error.code!=='ESRCH';}
}}={}) {
  await mkdir(root,{recursive:true,mode:0o700});
  const rootInfo=await lstat(root);
  if(!rootInfo.isDirectory()||rootInfo.isSymbolicLink()) throw new Error('Unsafe temporary directory');
  let removed=0;
  for(const entry of await readdir(root,{withFileTypes:true})) {
    if(!entry.isDirectory()||!/^crow-worker-[A-Za-z0-9]{6}$/.test(entry.name)) continue;
    const dir=join(root,entry.name);
    try {
      const info=await lstat(join(dir,marker));
      if(!info.isFile()||info.isSymbolicLink()||info.size>256) continue;
      const data=JSON.parse(await readFile(join(dir,marker),'utf8'));
      if(data.kind!=='crow-worker-v1'||!Number.isSafeInteger(data.pid)||data.pid<1||
        !Number.isFinite(data.created)||now-data.created<86400000||alive(data.pid)) continue;
      await rm(dir,{recursive:true,force:true});removed++;
    } catch { /* Leave unknown or inaccessible entries untouched. */ }
  }
  return removed;
}
