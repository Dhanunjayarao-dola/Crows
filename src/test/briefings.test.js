import { describe, expect, it } from 'vitest';
import { createHash, createHmac } from 'node:crypto';
import { signedR2 } from '../../supabase/functions/_shared/r2.js';
import { localBriefings } from '../lib/briefings/local';
const student={id:'student',roles:['student']};
const creator={id:'dev-user-creator-1',roles:['student','individual_creator']};
describe('briefing development workflow',()=>{
  it('keeps drafts private and prevents students from publishing',()=>{
    const data={title:'Test concept',topic:'Circuits',exam:'rrb-je',subject:'network-theory',language:'en',category:'concept'};
    expect(()=>localBriefings.draft(student,data)).toThrow();
    const id=localBriefings.draft(creator,data);
    expect(localBriefings.list(student,{id})).toHaveLength(0);
    expect(localBriefings.list(creator,{own:true,id})).toHaveLength(1);
    expect(()=>localBriefings.action(creator,id,'publish',true,'')).toThrow();
    expect(()=>localBriefings.action(student,id,'remove',true,'')).toThrow();
  });
  it('deduplicates saves and follows and groups saved content by subject',()=>{
    const item=localBriefings.list(student)[0];
    for(let i=0;i<2;i++){
      localBriefings.action(student,item.id,'save',true,'');
      localBriefings.action(student,item.id,'follow',true,'');
    }
    expect(localBriefings.list(student,{saved:true}).filter(b=>b.id===item.id)).toHaveLength(1);
    expect(localBriefings.list(student,{id:item.id})[0].following).toBe(true);
    expect(()=>localBriefings.action(creator,item.id,'follow',true,'')).toThrow();
  });
  it('excludes self engagement and rejects unauthorized moderation',()=>{
    const b=localBriefings.list(creator).find(x=>x.creatorId===creator.id);
    const before=localBriefings.impact(creator);
    localBriefings.action(creator,b.id,'reach',true,'120');
    localBriefings.action(creator,b.id,'helpful',true,'');
    expect(localBriefings.impact(creator)).toEqual(before);
    expect(()=>localBriefings.reports(student)).toThrow();
  });
});
describe('private R2 request signing',()=>{
  it('signs the exact upload length and a canonical UTC timestamp',async()=>{
    const config={account:'a'.repeat(32),bucket:'crow-video',access:'example-access',secret:'example-secret'};
    const url=new URL(await signedR2(config,'PUT','incoming/test/file',300,new Date('2026-01-01T00:00:00Z'),123));
    expect(url.searchParams.get('X-Amz-Date')).toBe('20260101T000000Z');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;host');
    const sig=url.searchParams.get('X-Amz-Signature');url.searchParams.delete('X-Amz-Signature');
    const qs=url.search.slice(1).replace(/\+/g,'%20');
    const canonical=['PUT','/crow-video/incoming/test/file',qs,'content-length:123\nhost:'+url.host+'\n','content-length;host','UNSIGNED-PAYLOAD'].join('\n');
    const hash=createHash('sha256').update(canonical).digest('hex');
    const mac=(key,s)=>createHmac('sha256',key).update(s).digest();
    let key=mac('AWS4'+config.secret,'20260101');
    for(const part of ['auto','s3','aws4_request'])key=mac(key,part);
    expect(mac(key,['AWS4-HMAC-SHA256','20260101T000000Z','20260101/auto/s3/aws4_request',hash].join('\n')).toString('hex')).toBe(sig);
  });
  it('rejects traversal and invalid configuration',async()=>{
    await expect(signedR2({},'GET','a')).rejects.toThrow();
    await expect(signedR2({account:'a'.repeat(32),bucket:'crow-video',access:'a',secret:'b'},'GET','../private')).rejects.toThrow();
  });
});
