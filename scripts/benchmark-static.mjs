// Isolated, bounded static-shell benchmark. No hosted API or database traffic.
import { createServer, Agent, get } from 'node:http';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';

const shell = await readFile(new URL('../dist/index.html', import.meta.url));
const server = createServer((_req, res) => {
  res.writeHead(200, {'Content-Type':'text/html', 'Content-Length':shell.length});
  res.end(shell);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const agent = new Agent({ keepAlive:true, maxSockets:128 });
const url = `http://127.0.0.1:${server.address().port}/`;
try {
  for (const users of [50,100,500,1000]) {
    const start=performance.now(), cpu=process.cpuUsage(), times=[];
    let errors=0;
    await Promise.all(Array.from({length:users},()=>new Promise(resolve=>{
      const t=performance.now();
      const finish=()=>{times.push(performance.now()-t);resolve();};
      const req=get(url,{agent,timeout:15000},res=>{
        if(res.statusCode!==200)errors++;
        res.resume();res.on('end',finish);res.on('error',()=>{errors++;finish();});
      });
      req.on('timeout',()=>req.destroy());req.on('error',()=>{errors++;finish();});
    })));
    const elapsed=performance.now()-start, usage=process.cpuUsage(cpu);
    times.sort((a,b)=>a-b);
    console.log(JSON.stringify({users,maxSockets:128,requests:times.length,errors,
      elapsedMs:Math.round(elapsed),requestsPerSecond:Math.round(users*1000/elapsed),
      p95Ms:Math.round(times[Math.ceil(times.length*.95)-1]),
      cpuMs:Math.round((usage.user+usage.system)/1000),rssMiB:Math.round(process.memoryUsage().rss/1048576)}));
  }
} finally { agent.destroy();server.close(); }
