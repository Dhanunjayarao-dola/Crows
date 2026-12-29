// Generate original, silent development lesson clips using an installed Chrome.
// These are fictional editorial fixtures, never hosted or presented as real uploads.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { DEV_BRIEFINGS } from '../src/data/devBriefings.js';
const chrome=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile=await mkdtemp(join(tmpdir(),'crow-chrome-'));
const proc=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
let socket;
try {
  let port;
  for(let i=0;i<100;i++){try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}catch{await sleep(200);}}
  if(!port) throw new Error('Chrome did not start');
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  const result=await new Promise((resolve,reject)=>{
    socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id===1) m.error||m.result?.exceptionDetails?reject(new Error('Clip rendering failed')):resolve(m.result.result.value);};
    const run=async (items)=>{
      const render=async item=>{
        const canvas=document.createElement('canvas');canvas.width=360;canvas.height=640;
        const c=canvas.getContext('2d'), stream=canvas.captureStream(24);
        const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:350000});
        const blobs=[];recorder.ondataavailable=e=>blobs.push(e.data);
        const done=new Promise(r=>recorder.onstop=r);
        const wrap=(s,x,y,width,line)=>{let row='';for(const word of s.split(' ')){const n=row?row+' '+word:word;if(c.measureText(n).width>width&&row){c.fillText(row,x,y);y+=line;row=word;}else row=n;}c.fillText(row,x,y);};
        let start=performance.now();
        const draw=()=>{const t=Math.min(1,(performance.now()-start)/8000);
          const g=c.createLinearGradient(0,0,360,640);g.addColorStop(0,'#22153f');g.addColorStop(1,'#10131e');c.fillStyle=g;c.fillRect(0,0,360,640);
          c.fillStyle='#bca2ff';c.font='bold 14px sans-serif';c.fillText('CROW  /  DEV LESSON',24,40);
          c.strokeStyle='#a78bfa';c.lineWidth=3;c.beginPath();c.arc(180,220,95,0,Math.PI*2*t);c.stroke();
          c.fillStyle='#eee9ff';c.font='bold 22px sans-serif';wrap(item.topic,25,365,310,28);
          c.font='18px sans-serif';c.fillStyle='#d6d0e6';wrap(t<0.45?item.title:item.note,25,455,310,25);
          c.fillStyle='#a78bfa';c.fillRect(24,603,312*t,4);
          if(t<1)requestAnimationFrame(draw);else recorder.stop();
        };
        recorder.start();draw();await done;stream.getTracks().forEach(t=>t.stop());
        return await new Promise(r=>{const reader=new FileReader();reader.onload=()=>r(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(blobs,{type:'video/webm'}));});
      };
      return await Promise.all(items.map(render));
    };
    socket.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:'('+run.toString()+')('+JSON.stringify(DEV_BRIEFINGS)+')',awaitPromise:true,returnByValue:true}}));
  });
  const dest=new URL('../fixtures/briefings/',import.meta.url);await mkdir(dest,{recursive:true});
  await Promise.all(result.map((b,i)=>writeFile(new URL(DEV_BRIEFINGS[i].art+'.webm',dest),Buffer.from(b,'base64'))));
} finally {socket?.close();proc.kill();await sleep(500);await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
