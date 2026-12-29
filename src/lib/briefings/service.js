import { supabase, isDevelopment } from '../supabase';
import { rpc } from '../database';
export const CATEGORIES=[
  ['preparation','Preparation update'],['trick','Trick or formula'],['concept','Concept explanation'],
  ['pyq','PYQ solution'],['announcement','Exam announcement'],['current-affairs','Current affairs'],
  ['revision','Revision'],['strategy','Learning strategy'],['creator-update','Creator announcement'],
];
const dev = () => import.meta.env.DEV && isDevelopment;
const local = async () => (await import('./local')).localBriefings;
export function rankBriefings(rows,user) {
  const relevance=b=>(user.targetExamSlugs?.includes(b.exam)?2:0)+(user.targetSubjectSlugs?.includes(b.subject)?2:0)
    +(user.preferredLanguages?.includes(b.language)?1:0);
  return [...rows].sort((a,b)=>relevance(b)-relevance(a));
}
export async function listBriefings(user, options={}) {
  if(dev()) return (await local()).list(user,options);
  return rpc('crow_briefings',{exam_filter:options.exam||null,subject_filter:options.subject||null,
    language_filter:options.language||null,category_filter:options.category||null,topic_filter:options.topic||null,
    own_only:!!options.own,saved_only:!!options.saved,item_id:options.id||null,handle_filter:options.handle||null});
}
export async function saveDraft(user, data, id=null) {
  if(dev()) return (await local()).draft(user,data,id);
  return rpc('crow_briefing_draft',{payload:{title:data.title,description:data.description,category:data.category,
    exam:data.exam,subject:data.subject,topic:data.topic,language:data.language,source_url:data.sourceUrl,
    source_date:data.sourceDate,deadline:data.deadline,captions_text:data.captionsText},item_id:id});
}
export async function briefingAction(user,id,action,value=true,detail='') {
  if(dev()) return (await local()).action(user,id,action,value,detail);
  return rpc('crow_briefing_action',{item_id:id,action,value,detail:String(detail)});
}
async function mediaRequest(id,action,size,type) {
  const {data,error}=await supabase.functions.invoke('briefing-media',{body:{id,action,size,type}});
  if(error?.context?.status===429) throw new Error('Video quota or request limit reached. Try again later or contact an administrator.');
  if(error||!data) throw new Error('Video service unavailable or access denied.');
  return data;
}
export async function briefingMedia(user,id) {
  if(dev()) return (await local()).media(user,id);
  return mediaRequest(id,'play');
}
export async function uploadBriefing(user,id,file,onProgress=()=>{}) {
  if(!file||file.size>100*1024*1024||!file.size) throw new Error('Choose a video up to 100 MB.');
  if(dev()) return (await local()).upload(user,id,file,onProgress);
  if(!['video/mp4','video/webm','video/quicktime'].includes(file.type)) throw new Error('Choose an MP4, WebM or QuickTime video.');
  const {url}=await mediaRequest(id,'upload',file.size,file.type);
  try {
    await new Promise((resolve,reject)=>{
      const xhr=new XMLHttpRequest();xhr.open('PUT',url);
      xhr.upload.onprogress=e=>{if(e.lengthComputable) onProgress(Math.round(e.loaded/e.total*100));};
      xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error('Upload failed.'));
      xhr.onerror=()=>reject(new Error('Upload failed.'));
      const form=new FormData();form.append('cacheControl','0');form.append('file',file);
      xhr.send(form);
    });
    await rpc('crow_briefing_complete',{item_id:id});
  } catch(error) {
    await briefingAction(user,id,'reset').catch(()=>{});
    throw error;
  }
}
export async function impact(user) {
  if(dev()) return (await local()).impact(user);
  return rpc('crow_briefing_impact');
}
export async function publicImpact(user,handle) {
  if(dev()) {
    const rows=await listBriefings(user);
    const items=rows.filter(b=>b.handle===handle);
    return {published:items.length,concepts:new Set(items.map(b=>b.subject+':'+b.topic)).size};
  }
  return rpc('crow_public_impact',{handle});
}
export async function moderationReports(user) {
  if(dev()) return (await local()).reports(user);
  return rpc('crow_briefing_reports');
}
export async function moderate(user,reportId,decision) {
  if(dev()) return (await local()).moderate(user,reportId,decision);
  return rpc('crow_briefing_moderate',{report_id:reportId,decision});
}
export async function verifyNotice(user,id) {
  if(dev()) throw new Error('Official verification requires the hosted moderation service.');
  return rpc('crow_briefing_moderate',{report_id:null,decision:'',verify_notice:true,item_id:id});
}
