import { describe, expect, it, vi } from 'vitest';
import { validMediaKey, videoStorage } from '../../supabase/functions/_shared/video-storage.js';

describe('private briefing storage boundary',()=>{
  it('rejects traversal, empty segments and URL injection',()=>{
    for(const key of ['../private','a//b','a/./b','https://example.com','a?token=x'])
      expect(validMediaKey(key)).toBe(false);
    expect(validMediaKey('processed/id/lease/video.mp4')).toBe(true);
  });
  it('signs only server-selected keys and never enables overwrite',async()=>{
    const files={
      createSignedUploadUrl:vi.fn().mockResolvedValue({data:{signedUrl:'upload'},error:null}),
      createSignedUrl:vi.fn().mockResolvedValue({data:{signedUrl:'play'},error:null})
    };
    const client={storage:{from:vi.fn(()=>files)}};
    const store=videoStorage({bucket:'crow-briefings',client});
    expect(await store.upload('incoming/user/id')).toEqual({url:'upload',provider:'supabase'});
    expect(files.createSignedUploadUrl).toHaveBeenCalledWith('incoming/user/id',{upsert:false});
    expect(await store.sign('GET','processed/id/video.mp4')).toBe('play');
    expect(files.createSignedUrl).toHaveBeenCalledWith('processed/id/video.mp4',300);
    await expect(store.sign('PUT','incoming/user/id')).rejects.toThrow();
    await expect(store.sign('GET','../private')).rejects.toThrow();
  });
  it('fails closed when configuration or signing fails',async()=>{
    expect(()=>videoStorage({})).toThrow();
    const client={storage:{from:()=>({createSignedUrl:async()=>({error:true})})}};
    await expect(videoStorage({bucket:'private',client}).sign('GET','a')).rejects.toThrow();
  });
});
