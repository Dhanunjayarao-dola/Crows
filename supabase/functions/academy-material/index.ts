import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
const env=(n:string)=>Deno.env.get(n)||'';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
 const origin=env('CROW_APP_ORIGIN'),headers={'Access-Control-Allow-Origin':origin,
 'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-supabase-api-version',
 'Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Vary':'Origin'};
 const reply=(d:unknown,status=200)=>Response.json(d,{status,headers});
 if(!origin||req.headers.get('origin')!==origin)return reply({error:'Origin denied'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({error:'Method denied'},405);
 try{
 const auth=req.headers.get('authorization')||'';if(!auth.startsWith('Bearer '))return reply({error:'Authentication required'},401);
 const admin=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await admin.auth.getUser(auth.slice(7));
 if(error||!user)return reply({error:'Authentication required'},401);
 const {id,documentId,verification,staffReview,assignmentId,studentId}=await req.json();
 if(!uuid.test(id||'')||!uuid.test(documentId||''))return reply({error:'Invalid request'},400);
 if((assignmentId||studentId)&&(!uuid.test(assignmentId||'')||!uuid.test(studentId||'')))return reply({error:'Invalid request'},400);
 const path=staffReview===true&&verification===true&&!assignmentId
 ?await admin.rpc('crow_phase8_review_document',{u:user.id,i:id,d:documentId})
 :assignmentId?await admin.rpc('crow_academy_submission_document',{
 p_uid:user.id,p_assignment:assignmentId,p_student:studentId,p_document:documentId
 }):await admin.rpc('crow_academy_document',{p_uid:user.id,p_id:id,p_document:documentId,p_verification:verification===true});
 if(path.error||!path.data)return reply({error:'Access denied'},403);
 const signed=await admin.storage.from('crow-study-pdfs').createSignedUrl(path.data,60);
 if(signed.error||!signed.data)return reply({error:'Document unavailable'},403);
 return reply({url:signed.data.signedUrl});
 }catch{return reply({error:'Access denied'},403);}
});
