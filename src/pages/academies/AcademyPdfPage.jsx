import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { academy } from '../../lib/academy/service';
import { useStudyTimer } from '../../context/StudyTimerContext';

GlobalWorkerOptions.workerSrc=workerUrl;
export function AcademyPdfPage() {
 const {course,document}=useParams(),{openTimer}=useStudyTimer();
 const [pdf,setPdf]=useState(null),[page,setPage]=useState(1),[error,setError]=useState('');
 const canvas=useRef(null);
 useEffect(()=>{let active=true,loading;
  academy.document(course,document).then(url=>{
   if(!active)return;loading=getDocument({url,enableXfa:false});
   return loading.promise.then(doc=>{if(active)setPdf(doc);});
  }).catch(()=>{if(active)setError('Course document unavailable. Check your current enrolment.');});
  return()=>{active=false;if(loading)loading.destroy();};
 },[course,document]);
 useEffect(()=>{if(!pdf)return;let active=true,task;
  pdf.getPage(page).then(p=>{if(!active||!canvas.current)return;
   const base=p.getViewport({scale:1}),view=p.getViewport({scale:Math.min(900,window.innerWidth-48)/base.width});
   const c=canvas.current;c.width=view.width;c.height=view.height;
   task=p.render({canvas:c,canvasContext:c.getContext('2d'),viewport:view});return task.promise;
  }).catch(e=>{if(active&&e.name!=='RenderingCancelledException')setError('Page rendering failed.');});
  return()=>{active=false;task?.cancel();};
 },[pdf,page]);
 return <main className="learn-page"><Link to="/my-courses">My Courses</Link><h1>Course PDF workspace</h1>
 {error&&<p role="alert">{error}</p>}
 <div><button disabled={!pdf||page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button>
  <span> Page {page} / {pdf?.numPages||'…'} </span>
 <button disabled={!pdf||page>=pdf.numPages} onClick={()=>setPage(p=>p+1)}>Next</button>
 <button onClick={()=>openTimer()}>Study with timer</button></div>
 {pdf&&<canvas ref={canvas} style={{maxWidth:'100%',height:'auto'}}/>}</main>;
}
