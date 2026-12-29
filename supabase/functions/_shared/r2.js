// S3 SigV4 presigning for a private R2 bucket. Runs only on the server/worker.
const enc = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('');
const hash = async s => hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const hmac = async (key,s) => {
  const k = await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return crypto.subtle.sign('HMAC',k,enc.encode(s));
};
const escape = s => encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
export async function signedR2(config, method, key, ttl=300, date=new Date(), length=null) {
  const {account,bucket,access,secret} = config;
  if (!/^[a-f0-9]{32}$/i.test(account||'') || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket||'') ||
      !access || !secret || !['GET','PUT','DELETE','HEAD'].includes(method) ||
      !/^[A-Za-z0-9/_\-.]+$/.test(key) || key.split('/').some(p=>!p||p==='.'||p==='..') || ttl<1 || ttl>900)
    throw new Error('Invalid storage configuration');
  const host=account+'.r2.cloudflarestorage.com';
  const path='/'+escape(bucket)+'/'+key.split('/').map(escape).join('/');
  const stamp=date.toISOString().replace(/[:-]|\.\d{3}/g,'');
  const day=stamp.slice(0,8), scope=day+'/auto/s3/aws4_request';
  if(length!==null && (!Number.isSafeInteger(length)||length<1)) throw new Error('Invalid size');
  const headers=length===null?'host':'content-length;host';
  const query={'X-Amz-Algorithm':'AWS4-HMAC-SHA256','X-Amz-Credential':access+'/'+scope,
    'X-Amz-Date':stamp,'X-Amz-Expires':String(ttl),'X-Amz-SignedHeaders':headers};
  const qs=Object.entries(query).sort(([a],[b])=>a<b?-1:1).map(([k,v])=>escape(k)+'='+escape(v)).join('&');
  const canonical=[method,path,qs,(length===null?'':'content-length:'+length+'\n')+'host:'+host+'\n',headers,'UNSIGNED-PAYLOAD'].join('\n');
  const toSign=['AWS4-HMAC-SHA256',stamp,scope,await hash(canonical)].join('\n');
  let signing=await hmac(enc.encode('AWS4'+secret),day);
  for(const part of ['auto','s3','aws4_request']) signing=await hmac(signing,part);
  return 'https://'+host+path+'?'+qs+'&X-Amz-Signature='+hex(await hmac(signing,toSign));
}
