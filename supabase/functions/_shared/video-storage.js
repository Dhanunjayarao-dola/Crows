import { signedR2 } from './r2.js';

// Keys are opaque to clients. Only trusted server code selects a provider.
export function validMediaKey(key) {
  return typeof key==='string' && /^[A-Za-z0-9/_\-.]+$/.test(key) &&
    !key.split('/').some(part=>!part || part==='.' || part==='..');
}
export function videoStorage({provider='supabase',bucket,client,r2}={}) {
  if(provider==='r2') return {sign:(method,key,ttl=300,length=null)=>signedR2(r2,method,key,ttl,new Date(),length)};
  if(provider!=='supabase'||!bucket||!client) throw new Error('Storage configuration unavailable');
  const files=client.storage.from(bucket);
  return {
    async upload(key) {
      if(!validMediaKey(key)) throw new Error('Invalid media key');
      const {data,error}=await files.createSignedUploadUrl(key,{upsert:false});
      if(error||!data) throw new Error('Storage signing failed');
      return {url:data.signedUrl,provider:'supabase'};
    },
    async sign(method,key,ttl=300) {
      if(method!=='GET'||!validMediaKey(key)||ttl<1||ttl>900) throw new Error('Invalid media request');
      const {data,error}=await files.createSignedUrl(key,ttl);
      if(error||!data) throw new Error('Storage signing failed');
      return data.signedUrl;
    }
  };
}
