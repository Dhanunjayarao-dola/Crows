import { rpc } from '../database';
import { supabase } from '../supabase';
export const academy={
 storefront:i=>rpc('crow_academy_storefront',{i}),
 analytics:i=>rpc('crow_academy_analytics',{i}),
 reviewQueue:()=>rpc('crow_academy_review_queue'),
 catalog:(i=null,mine=false)=>rpc('crow_academy_catalog',{i,mine}),
 workspace:i=>rpc('crow_academy_workspace',{i}),
 calendar:day=>rpc('crow_academy_calendar',{day}),
 manage:(i,action,p)=>rpc('crow_academy_manage',{i,action,p}),
 work:(i,action,p)=>rpc('crow_academy_work',{i,action,p}),
 enrol:(b,cancel=false)=>rpc('crow_academy_enrol',{b,cancel}),
 schedule:(b,m,p)=>rpc('crow_academy_schedule',{b,m,p}),
 review:(i,decision,note)=>rpc('crow_academy_review',{i,decision,note}),
 assessment:p=>rpc('crow_academy_assessment_create',{p}),
 async submissionDocument(assignmentId,studentId,documentId){
  const {data,error}=await supabase.functions.invoke('academy-material',{body:{id:assignmentId,assignmentId,studentId,documentId}});
  if(error||!data?.url)throw Error('Document access denied.');return data.url;
 },
 async document(id,documentId,verification=false){
  const {data,error}=await supabase.functions.invoke('academy-material',{body:{id,documentId,verification}});
  if(error||!data?.url)throw Error('Document access denied.');return data.url;
 }
};
