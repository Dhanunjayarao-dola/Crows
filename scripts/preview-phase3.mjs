// Local-only visual acceptance. Uses installed Chrome and fictional dev accounts.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
process.env.VITE_SUPABASE_URL='';process.env.VITE_SUPABASE_ANON_KEY='';
const server=await createServer({server:{port:5199,strictPort:true,host:'127.0.0.1'}});
await server.listen();
const profile=await mkdtemp(join(tmpdir(),'crow-preview-'));
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
  {stdio:'ignore',windowsHide:true});
let ws;
try {
  let port;
  for(let i=0;i<100;i++){try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}catch{await sleep(200);}}
  if(!port)throw new Error('Chrome unavailable');
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0;const pending=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){const [r,j]=pending.get(m.id);pending.delete(m.id);m.error?j(new Error(m.error.message)):r(m.result);}};
  const call=(method,params={})=>new Promise((r,j)=>{const id=++seq;pending.set(id,[r,j]);ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true})).result.value;
  async function until(expression){for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(150);}throw new Error('Preview did not become ready');}
  await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:'http://127.0.0.1:5199/login'});
  await until("!![...document.querySelectorAll('button')].find(b=>b.textContent.includes('Aarav Kulkarni'))");
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Aarav Kulkarni')).click()");
  await until("document.querySelectorAll('article').length===6");
  await sleep(700);
  const dir=new URL('../docs/screenshots/phase3/',import.meta.url);await mkdir(dir,{recursive:true});
  const shot=async name=>{const {data}=await call('Page.captureScreenshot',{format:'jpeg',quality:85});await writeFile(new URL(name,dir),Buffer.from(data,'base64'));};
  await shot('home-1440.jpg');
  await call('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
  await evaluate("document.querySelector('article a[aria-label^=\"Watch\"]').click()");
  await until("!!document.querySelector('video[src]')");
  const play=await evaluate("document.querySelector('video').play().then(()=>true).catch(e=>({error:e.name,message:e.message}))");
  await sleep(1000);
  console.log('Local playback state',play,await evaluate("(()=>{const v=document.querySelector('video');return {time:v?.currentTime,paused:v?.paused,ready:v?.readyState,network:v?.networkState,error:v?.error?.code,duration:v?.duration}})()"));
  await until("document.querySelector('video').currentTime > 0.3");
  await evaluate("document.querySelector('video').pause()");
  await shot('player-1366.jpg');
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Save')).click()");
  await until("[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Saved'))");
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Next')).click()");
  await until("location.pathname.includes('fixture-curve') && !!document.querySelector('video[src]')");
  console.log('Local fictional playback, save and vertical navigation passed; previews captured.');
} finally {ws?.close();proc.kill();await server.close();await sleep(500);await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
