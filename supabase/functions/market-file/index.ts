import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
const env=(n:string)=>Deno.env.get(n)||'';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
  const origin=env('CROW_APP_ORIGIN');
  const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST,OPTIONS',
    'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-supabase-api-version',
    'Cache-Control':'no-store','Vary':'Origin'};
  const reply=(d:unknown,status=200)=>Response.json(d,{status,headers});
  if(!origin||req.headers.get('origin')!==origin) return reply({error:'Origin denied'},403);
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
  if(req.method!=='POST') return reply({error:'Method denied'},405);
  try {
    const token=(req.headers.get('authorization')||'').replace(/^Bearer /,'');
    const admin=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error}=await admin.auth.getUser(token);
    if(error||!user) return reply({error:'Authentication required'},401);
    const {id,preview}=await req.json();
    if(!uuid.test(id||'')) return reply({error:'Invalid request'},400);
    const path=await admin.rpc('crow_market_file',{u:user.id,offer:id,preview:preview===true});
    if(path.error||!path.data?.path) return reply({error:'Access denied'},403);
    const signed=await admin.storage.from('crow-study-pdfs').createSignedUrl(path.data.path,60,
      path.data.download?{download:true}:undefined);
    if(signed.error||!signed.data) return reply({error:'File unavailable'},403);
    return reply({url:signed.data.signedUrl,download:path.data.download});
  } catch { return reply({error:'Access denied'},403); }
});
