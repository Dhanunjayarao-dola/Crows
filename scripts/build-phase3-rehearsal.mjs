import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const migration=await readFile(new URL('../supabase/migrations/005_daily_briefings.sql',import.meta.url),'utf8');
const checks=await readFile(new URL('../supabase/tests/phase3_security_checks.sql',import.meta.url),'utf8');
const roles=await readFile(new URL('../supabase/tests/phase3_role_checks.sql',import.meta.url),'utf8');
if(!/^--[^\n]*\n/.test(migration)||!/^begin;/m.test(migration)||!/commit;\s*$/i.test(migration)||
  /\b(commit|rollback)\s*;/i.test(migration.replace(/commit;\s*$/i,''))) throw new Error('Unexpected migration boundaries');
const body=migration.replace(/^begin;\s*/m,'').replace(/commit;\s*$/i,'');
const structural='-- ROLLBACK ONLY. Review before use.\nbegin;\nset local lock_timeout=\'3s\';\nset local statement_timeout=\'60s\';\n'+body+'\n'+checks+'\nrollback;\n';
await writeFile(new URL('../supabase/tests/phase3_structural_rehearsal.sql',import.meta.url),structural);
await writeFile(new URL('../supabase/tests/phase3_structural_rehearsal.sql.sha256',import.meta.url),createHash('sha256').update(structural).digest('hex')+'\n');
const sql='-- ROLLBACK ONLY. Review before use.\nbegin;\nset local lock_timeout=\'3s\';\nset local statement_timeout=\'60s\';\n'+body+'\n'+checks+'\n'+roles+'\nrollback;\n';
const target=new URL('../supabase/tests/phase3_rehearsal.generated.sql',import.meta.url);
await writeFile(target,sql);
await writeFile(new URL('../supabase/tests/phase3_rehearsal.generated.sql.sha256',import.meta.url),createHash('sha256').update(sql).digest('hex')+'\n');
