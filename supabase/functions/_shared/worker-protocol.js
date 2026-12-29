export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TOKEN=/^[0-9a-f]{64}$/;
export const ASSETS={
  video:{type:'video/mp4',limit:40*1024*1024},
  poster:{type:'image/jpeg',limit:4*1024*1024},
  captions:{type:'text/vtt',limit:30000}
};
export async function tokenHash(token) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function readBounded(body,limit) {
  if(!body) throw new Error('Missing body');
  const reader=body.getReader(), chunks=[]; let size=0;
  try {
    for(;;) {
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>limit) { await reader.cancel(); throw new Error('Body too large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  if(!size) throw new Error('Empty body');
  const result=new Uint8Array(size); let offset=0;
  for(const chunk of chunks) {result.set(chunk,offset);offset+=chunk.byteLength;}
  return result;
}
export function validAssetBytes(asset,bytes) {
  if(asset==='video') return bytes.length>=12 && String.fromCharCode(...bytes.slice(4,8))==='ftyp';
  if(asset==='poster') return bytes.length>=3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  if(asset==='captions') return new TextDecoder().decode(bytes.slice(0,7))==='WEBVTT\n'
    || new TextDecoder().decode(bytes.slice(0,8))==='WEBVTT\r\n';
  return false;
}
