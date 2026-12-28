// Offline column/type inventory from the reviewed migration.
import { readFileSync } from 'node:fs';
const sql = readFileSync(new URL('../migrations/003_preparation_foundation.sql', import.meta.url), 'utf8');
const expected = {};
const types = { uuid:'uuid', text:'text', integer:'integer', date:'date', jsonb:'jsonb', boolean:'boolean',
  timestamptz:'timestamp with time zone', time:'time without time zone' };
function add(table, column, type) {
  if (!types[type]) throw Error('Unexpected type: ' + type);
  expected[table + '.' + column] = types[type];
}
for (const [,table,body] of sql.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/gi))
  for (const [,column,type] of body.matchAll(/^  (\w+) (uuid|text|integer|date|jsonb|boolean|timestamptz|time)\b/gim))
    add(table,column,type);
for (const [,table,body] of sql.matchAll(/alter table public\.(preparation_tasks|preparation_targets)\s+([\s\S]*?);/gi))
  for (const [,column,type] of body.matchAll(/add column (\w+) (uuid|text|integer|date|jsonb|timestamptz|time)\b/gi))
    add(table,column,type);
console.log(JSON.stringify(expected));
