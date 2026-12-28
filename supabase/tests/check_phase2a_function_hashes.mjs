// Offline extraction of the exact 003 function bodies for comparison.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const sql = readFileSync(new URL('../migrations/003_preparation_foundation.sql', import.meta.url), 'utf8');
const entries = [...sql.matchAll(/create function\s+(\w+\.\w+)\([\s\S]*?\bas \$\$([\s\S]*?)\$\$;/gi)];
console.log(JSON.stringify(Object.fromEntries(entries.map(([,name,body]) =>
  [name,createHash('md5').update(body).digest('hex')]))));
