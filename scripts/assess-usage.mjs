// Accept aggregate CLI JSON on stdin. Never requests or prints credentials.
import { readFile } from 'node:fs/promises';
const config=JSON.parse(await readFile(new URL('../ops/monitoring.json',import.meta.url),'utf8'));
let input='';for await(const chunk of process.stdin)input+=chunk;
const payload=JSON.parse(input), usage=payload.rows?.[0]?.usage||payload.usage;
if(!usage)throw Error('Aggregate usage is required.');
let highest=0;
for(const [metric,limit] of Object.entries(config.quotas)) {
  if(!Number.isFinite(usage[metric])||limit<=0)throw Error('Missing or invalid metric: '+metric);
  const percent=100*usage[metric]/limit;
  const level=config.thresholds.filter(t=>percent>=t).at(-1)||0;
  highest=Math.max(highest,level);
  console.log(`${metric}: ${percent.toFixed(1)}% ${level?'warning '+level+'%':'within threshold'}`);
}
for(const metric of ['database_connections','video_processing'])
  if(Number.isFinite(usage[metric]))console.log(`${metric}: ${usage[metric]}`);
process.exitCode=highest>=95?2:highest>=70?1:0;
