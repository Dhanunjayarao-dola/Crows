import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { dirname,resolve } from 'node:path';
import { createHash } from 'node:crypto';
const migration=await readFile(new URL('../supabase/migrations/007_scoped_briefing_worker.sql',import.meta.url),'utf8');
const checks=await readFile(new URL('../supabase/tests/phase3_worker_checks.sql',import.meta.url),'utf8');
if((migration.match(/^begin;\s*$/gim)||[]).length!==1||
  (migration.match(/^commit;\s*$/gim)||[]).length!==1||!/^commit;\s*$/im.test(migration.trimEnd().split('\n').at(-1)))
  throw new Error('Unexpected migration wrapper');
const body=migration.replace(/^begin;\s*$/im,'').replace(/^commit;\s*$/im,'');
const sql="-- ROLLBACK ONLY\nbegin;\nset local lock_timeout='3s';\nset local statement_timeout='60s';\n"+
  body+'\n'+checks+'\nrollback;\n';
const output=resolve(process.argv[2]||'.local-tools/worker-rehearsal.sql');
await mkdir(dirname(output),{recursive:true});
await writeFile(output,sql);
await writeFile(output+'.sha256',createHash('sha256').update(sql).digest('hex')+'\n');
console.log('Rollback rehearsal and checksum prepared.');
