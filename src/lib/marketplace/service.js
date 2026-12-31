import { rpc } from '../database';
import { isSupabaseConfigured, supabase } from '../supabase';
export {rupees,toPaise,commissionSplit} from './finance';

const call=(name,args={})=>{
  if(!isSupabaseConfigured) throw Error('Marketplace requires the configured development backend.');
  return rpc(name,args);
};
// Public builds never expose development payment controls.
const sandboxAvailable=()=>import.meta.env.DEV;
export const market={
  status:async()=>{const status=await call('crow_market_status');return sandboxAvailable()?status:{...status,simulation:false,gatewayTest:false};},
  catalog:(mine=false)=>call('crow_market_catalog',{p_mine:mine}),
  offer:p=>call('crow_market_offer',{p}),
  order:(offer,request,provider='simulation')=>{
    if(!sandboxAvailable()&&provider!=='simulation')throw Error('Test payments are disabled.');
    return call('crow_market_order',{offer,request,provider});
  },
  simulate:(rid,outcome,event_id)=>{if(!sandboxAvailable())throw Error('Test payments are disabled.');return call('crow_market_simulate',{rid,outcome,event_id});},
  cancel:rid=>call('crow_market_cancel',{rid}),
  history:()=>call('crow_market_history'),
  review:(rid,rating,body)=>call('crow_market_review',{rid,rating,body}),
  report:(offer,reason)=>call('crow_market_report',{offer,reason}),
  dispute:(rid,reason)=>call('crow_market_dispute',{rid,reason}),
  refund:(rid,amount,reason,key)=>call('crow_market_refund_request',{rid,amount,reason,key}),
  consume:(rid,sid,restore=false)=>call('crow_market_consume',{rid,sid,restore}),
  earnings:()=>call('crow_market_earnings'),
  content:offer=>call('crow_market_content',{offer}),
  link:(cat,src)=>call('crow_market_link',{cat,src}),
  bookings:sid=>call('crow_market_bookings',{sid}),
  admin:(action,p={})=>call('crow_market_admin',{action,p}),
  async file(id,preview=false) {
    const {data,error}=await supabase.functions.invoke('market-file',{body:{id,preview}});
    if(error||!data?.url) throw Error('File access denied.');
    return data;
  },
  async gateway(id,action,details={}) {
    if(!sandboxAvailable()) throw Error('Test payments are disabled.');
    const {data,error}=await supabase.functions.invoke('market-payments',{body:{id,action,...details}});
    if(error||!data) throw Error('Test gateway operation unavailable.');
    return data;
  },
};
export const categories=[
  ['pdf','PDF notes'],['formula','Formula sheets'],['revision','Revision materials'],
  ['question_bank','Original question bank'],['pyq','Lawfully sourced PYQs'],['roadmap','Roadmap'],
  ['timetable','Timetable'],['assessment','Mock test'],['test_series','Test series'],['session','Hourly learning'],
  ['package','Session package'],['mentorship','Monthly mentorship'],['course','Academy course'],
];
