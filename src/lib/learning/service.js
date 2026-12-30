import { rpc } from '../database';
import { supabase } from '../supabase';

export const learning = {
  list: (id=null,mine=false) => rpc('crow_learning_list',{p_id:id,p_mine:mine}),
  create: data => rpc('crow_learning_create',{p:data}),
  book: (id,cancel=false) => rpc('crow_learning_book',{p_id:id,p_cancel:cancel}),
  cancel: id => rpc('crow_learning_cancel',{p_id:id}),
  feedback: (id,rating,body) => rpc('crow_learning_feedback',{p_id:id,p_rating:rating,p_body:body}),
  impact: () => rpc('crow_learning_impact'),
  workspace: (id,action='read',payload={}) => rpc('crow_class_workspace',{p_id:id,p_action:action,p_payload:payload}),
  async classroom(id,action,target) {
    const {data,error}=await supabase.functions.invoke('classroom',{body:{id,action,target}});
    if(error||!data) throw Error('Classroom operation denied or unavailable.');
    return data;
  },
};
export const assessments = {
  list: () => rpc('crow_assessment_list'),
  questions: () => rpc('crow_question_list'),
  question: p => rpc('crow_question_create',{p}),
  create: p => rpc('crow_assessment_create',{p}),
  publish: id => rpc('crow_assessment_publish',{p_id:id}),
  start: id => rpc('crow_attempt_start',{p_id:id}),
  attempt: (id,action='read',payload={}) => rpc('crow_attempt',{p_id:id,p_action:action,p_payload:payload}),
  history: () => rpc('crow_attempt_history'),
  ranking: id => rpc('crow_assessment_ranking',{p_id:id}),
};
export function remainingSeconds(expiresAt,serverNow,elapsedMs=0) {
  return Math.max(0,Math.ceil((Date.parse(expiresAt)-Date.parse(serverNow)-elapsedMs)/1000));
}
export function formatClock(seconds) {
  return String(Math.floor(Math.max(0,seconds)/60)).padStart(2,'0')+':'+String(Math.floor(Math.max(0,seconds)%60)).padStart(2,'0');
}
