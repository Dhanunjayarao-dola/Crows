// Apply once to an isolated download of the five development Edge Functions.
// This script edits local files only. Review the diff before deploying.
const fs = require('node:fs');
const base = process.argv[2];
if (!base) throw Error('Pass the downloaded supabase/functions directory');
const origin = 'https://phase9-recovery.crowhub.pages.dev';
for (const name of ['academy-material','briefing-media','live-room','classroom','market-file']) {
  const file = base + '/' + name + '/index.ts';
  let source = fs.readFileSync(file, 'utf8');
  const select = "(req.headers.get('origin')===" + JSON.stringify(origin) + "?" +
    JSON.stringify(origin) + ":env('CROW_APP_ORIGIN'))";
  if (name === 'briefing-media') {
    if (!source.includes("const origin=env('CROW_APP_ORIGIN');") ||
        !source.includes('Deno.serve(async req=>{')) throw Error('Unexpected source');
    source = source.replace("const origin=env('CROW_APP_ORIGIN');", '')
      .replace('Deno.serve(async req=>{', 'Deno.serve(async req=>{\n  const origin=' + select + ';');
  } else {
    const needle = "env('CROW_APP_ORIGIN')";
    if (source.split(needle).length !== 2) throw Error('Unexpected source');
    source = source.replace(needle, select);
  }
  fs.writeFileSync(file, source);
}
