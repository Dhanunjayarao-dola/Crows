import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = p => readFileSync(new URL(p, import.meta.url),'utf8');
const migration = read('../migrations/004_study_workspace.sql');
if (!/^begin;/m.test(migration) || !/commit;\s*$/i.test(migration)) throw Error('Unexpected envelope');
const body = migration.replace(/^begin;\s*$/m,'').replace(/\bcommit;\s*$/i,'');
if (/^\s*(commit|rollback|start transaction|end transaction)\s*;/im.test(body)) throw Error('Unsafe transaction control');
const sql = '-- ROLLBACK ONLY. Never select fragments.\nbegin;\nset local lock_timeout=\'3s\';\nset local statement_timeout=\'60s\';\n'
  + read('./phase2bg_rehearsal_guard.sql') + '\n' + body + '\n'
  + read('./phase2bg_security_checks.sql') + '\nrollback;\n';
if (/^\s*(commit|start transaction|end transaction)\s*;/im.test(sql) || !/rollback;\s*$/i.test(sql))
  throw Error('Unsafe rehearsal');
writeFileSync(new URL('./phase2bg_rehearsal.generated.sql',import.meta.url),sql);
console.log(createHash('sha256').update(sql).digest('hex'));
