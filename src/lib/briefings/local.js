// Development-only adapter. This module is never loaded by production builds.
import { DEV_BRIEFINGS } from '../../data/devBriefings';
import { DEV_SEED_CREATORS } from '../../data/devSeeds';
const key='crow_briefing_dev_v1';
function load(){
  if(!import.meta.env.DEV) throw new Error('Development adapter disabled.');
  const raw=localStorage.getItem(key);
  if(raw) return JSON.parse(raw);
  return {items:DEV_BRIEFINGS.map(x=>{
    const c=DEV_SEED_CREATORS.find(c=>c.displayHandle===x.handle);
    return {...x,id:'fixture-'+x.art,creatorId:c.userId,creatorName:c.fullName.split(' (')[0],description:x.note,category:'concept',
      status:'published',durationSeconds:8,publishedAt:x.date,fixture:true};
  }),follows:[],saves:[],reach:[],feedback:[],reports:[]};
}
const save=db=>localStorage.setItem(key,JSON.stringify(db));
function creator(user){
  if(!user?.roles?.includes('individual_creator')) throw new Error('Creator access required.');
}
const pair=(a,u,id)=>a.some(x=>x.user===u&&x.id===id);
function toggle(a,u,id,value){
  const i=a.findIndex(x=>x.user===u&&x.id===id);
  if(value&&i<0) a.push({user:u,id});
  if(!value&&i>=0) a.splice(i,1);
}
function blobStore(mode,id,blob){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('crow_briefing_media_v1',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('media');
    open.onerror=()=>reject(new Error('Local video storage unavailable.'));
    open.onsuccess=()=>{
      const db=open.result, tx=db.transaction('media',mode==='get'?'readonly':'readwrite');
      const req=mode==='get'?tx.objectStore('media').get(id):tx.objectStore('media').put(blob,id);
      tx.oncomplete=()=>{db.close();resolve(req.result);};tx.onerror=()=>{db.close();reject(new Error('Local video storage failed.'));};
    };
  });
}
export const localBriefings={
  list(user,o={}){
    const db=load(),u=user.id;
    return db.items.filter(b=>(b.status==='published'||(o.own&&b.creatorId===u))&&(!o.own||b.creatorId===u)
      &&(!o.saved||pair(db.saves,u,b.id))&&(!o.id||b.id===o.id)
      &&(!o.handle||b.handle===o.handle)
      &&['exam','subject','language','category'].every(k=>!o[k]||b[k]===o[k])
      &&(!o.topic||b.topic.toLowerCase().includes(o.topic.toLowerCase())))
      .map(b=>({...b,saved:pair(db.saves,u,b.id),following:pair(db.follows,u,b.creatorId),helpful:pair(db.feedback,u,b.id)}));
  },
  draft(user,data,id){
    creator(user);const db=load();
    if(!data.title?.trim()||!data.topic?.trim()||!data.exam||!data.subject||!data.language||!data.category)
      throw new Error('Complete the required fields.');
    if(id){
      const item=db.items.find(b=>b.id===id&&b.creatorId===user.id&&['draft','ready','published'].includes(b.status));
      if(!item) throw new Error('Draft unavailable.');
      Object.assign(item,data,{officialVerified:false});
    }else{
      const profiles=JSON.parse(localStorage.getItem('crow_dev_db_v1')||'{}').creators||DEV_SEED_CREATORS;
      id=crypto.randomUUID();db.items.unshift({...data,id,creatorId:user.id,handle:profiles.find(c=>c.userId===user.id)?.displayHandle||user.id,
        creatorName:user.fullName,status:'draft',publishedAt:null,officialVerified:false});
    }
    save(db);return id;
  },
  action(user,id,action,value,detail){
    const db=load(),b=db.items.find(x=>x.id===id);
    if(!b) throw new Error('Briefing unavailable.');
    if(['publish','remove','reset'].includes(action)){
      creator(user);if(b.creatorId!==user.id) throw new Error('Access denied.');
      if(action==='publish'&&b.status!=='ready') throw new Error('Video not ready.');
      if(action==='reset'&&!['processing','rejected'].includes(b.status)) throw new Error('Reset unavailable.');
      b.status=action==='publish'?'published':action==='remove'?'removed':'draft';
      if(action==='publish') b.publishedAt=new Date().toISOString();
    }else{
      if(b.status!=='published') throw new Error('Briefing unavailable.');
      if(action==='follow'){
        if(b.creatorId===user.id) throw new Error('Cannot follow yourself.');
        toggle(db.follows,user.id,b.creatorId,value);
      }else if(action==='save') toggle(db.saves,user.id,id,value);
      else if(action==='helpful'||action==='reach'){
        if(b.creatorId===user.id) return;
        if(action==='helpful') toggle(db.feedback,user.id,id,value);
        else if(Number(detail)>=Math.min(10,b.durationSeconds)) toggle(db.reach,user.id,id,true);
      }else if(action==='report'&&!db.reports.some(r=>r.user===user.id&&r.id===id)) db.reports.push({user:user.id,id,detail,reportId:crypto.randomUUID()});
    }
    save(db);
  },
  async media(user,id){
    const b=load().items.find(x=>x.id===id&&(x.status==='published'||x.creatorId===user.id));
    if(!b) throw new Error('Media unavailable.');
    if(b.fixture) return {video:'/@crow-fixtures/'+b.art+'.webm',poster:null,captions:null};
    const blob=await blobStore('get',id);
    if(!blob) throw new Error('Local video unavailable.');
    return {video:URL.createObjectURL(blob),poster:null,captions:null};
  },
  async upload(user,id,file,progress){
    creator(user);const db=load(),b=db.items.find(x=>x.id===id&&x.creatorId===user.id&&['draft','rejected'].includes(x.status));
    if(!b) throw new Error('Upload unavailable.');
    const url=URL.createObjectURL(file),v=document.createElement('video');
    try{
      v.src=url;await new Promise((resolve,reject)=>{v.onloadedmetadata=resolve;v.onerror=()=>reject(new Error('Invalid video.'));});
      if(!Number.isFinite(v.duration)||v.duration<1||v.duration>120||Math.abs(v.videoWidth/v.videoHeight-9/16)>0.025)
        throw new Error('Use a 9:16 portrait video up to 120 seconds.');
      progress(50);await blobStore('put',id,file);b.durationSeconds=Math.ceil(v.duration);b.status='ready';save(db);progress(100);
    }finally{URL.revokeObjectURL(url);}
  },
  impact(user){
    creator(user);const db=load(),items=db.items.filter(b=>b.creatorId===user.id&&b.status==='published');
    const ids=new Set(items.map(b=>b.id)),unique=a=>new Set(a.filter(x=>ids.has(x.id)&&x.user!==user.id).map(x=>x.user)).size;
    return {published:items.length,concepts:new Set(items.map(b=>b.subject+':'+b.topic)).size,learners:unique(db.reach),
      savers:unique(db.saves),helpful:db.feedback.filter(x=>ids.has(x.id)&&x.user!==user.id).length,
      followers:db.follows.filter(x=>x.id===user.id).length};
  },
  reports(user){if(!user.roles?.includes('platform_admin')) throw new Error('Access denied.');return load().reports;},
  moderate(user,id,decision){
    if(!user.roles?.includes('platform_admin')) throw new Error('Access denied.');
    const db=load(),r=db.reports.find(r=>r.reportId===id);
    if(!r) throw new Error('Report unavailable.');
    if(decision==='remove'){const b=db.items.find(b=>b.id===r.id);if(b)b.status='removed';}
    db.reports=db.reports.filter(x=>x!==r);save(db);
  },
};
