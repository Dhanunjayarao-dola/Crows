// Run only in a trusted server environment. Never print credentials or URLs.
const {SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:key}=process.env;
if(!url||!key) throw new Error('Trusted configuration required');
const response=await fetch(url+'/rest/v1/rpc/crow_briefing_storage_usage',{
  method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:'{}'
});
if(!response.ok) throw new Error('Storage monitoring unavailable');
const usage=await response.json();
console.log(JSON.stringify(usage));
if(usage.object_bytes>=usage.budget_bytes*0.8 || usage.reserved_bytes>=usage.budget_bytes*0.8)
  process.exitCode=2;
