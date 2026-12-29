import { describe, it, expect, beforeEach, vi } from 'vitest';
vi.mock('../lib/supabase',()=>({isDevelopment:true,isSupabaseConfigured:false,supabase:null}));
import { createLive, listLive, liveAction, liveChat, followLive, chatSettings, validateRoom, LIVE_MODES } from '../lib/live/service';
import { fitRect } from '../lib/live/screenShare';
import { liveGrants } from '../../supabase/functions/_shared/live-grants';

const host={id:'host',roles:['student','individual_creator']}, viewer={id:'viewer',roles:['student']};
const details={title:'Network revision',exam:'rrb-je',subject:'network-theory',topic:'Circuits',language:'en',mode:'silent'};
beforeEach(()=>localStorage.clear());
describe('live room security and lifecycle',()=>{
  it('defines room-scoped subscribe-only viewer grants',()=>{
    expect(liveGrants('room-1',false)).toEqual({room:'room-1',roomJoin:true,canSubscribe:true,canPublish:false,canPublishData:false});
    expect(liveGrants('room-1',true).canPublishSources).toEqual(['camera','microphone','screen_share','screen_share_audio']);
    expect(liveGrants('room-1','true').canPublish).toBe(false);
  });
  it('validates every mode, schedule and thumbnail',()=>{
    for(const [mode] of LIVE_MODES) expect(()=>validateRoom({...details,mode})).not.toThrow();
    expect(()=>validateRoom({...details,mode:'unknown'})).toThrow();
    expect(()=>validateRoom({...details,scheduledAt:'2001-01-01'})).toThrow();
    expect(()=>validateRoom({...details,thumbnailUrl:'http://example.com'})).toThrow();
  });
  it('restricts creation and lifecycle to the creator and removes ended rooms from discovery',async()=>{
    await expect(createLive(viewer,details)).rejects.toThrow(/Creator/);
    const id=await createLive(host,details);
    expect((await listLive(viewer))[0].chatEnabled).toBe(false);
    await expect(liveAction(viewer,id,'host_join')).rejects.toThrow();
    await liveAction(host,id,'host_join'); await liveAction(viewer,id,'viewer_join');
    await expect(liveAction(viewer,id,'end')).rejects.toThrow();
    await liveAction(host,id,'end'); expect(await listLive(viewer)).toEqual([]);
    expect((await listLive(host,{own:true}))[0].status).toBe('ended');
  });
  it('enforces chat slow mode, host moderation and removal',async()=>{
    const id=await createLive(host,{...details,mode:'concept'});await liveAction(host,id,'host_join');
    await liveChat(viewer,id,'send','Question');
    await expect(liveChat(viewer,id,'send','Again')).rejects.toThrow(/slow mode/);
    await expect(chatSettings(viewer,id,false,3)).rejects.toThrow();
    await liveAction(host,id,'mute',viewer.id);
    await expect(liveChat(viewer,id,'send','Blocked')).rejects.toThrow();
    await liveAction(host,id,'remove',viewer.id);
    await expect(liveAction(viewer,id,'viewer_join')).rejects.toThrow();
    await expect(liveChat(viewer,id)).rejects.toThrow();
  });
  it('keeps follow state scoped to the viewer',async()=>{
    await createLive(host,details);await followLive(viewer,host.id,true);
    expect((await listLive(viewer))[0].following).toBe(true);
    expect((await listLive({id:'other'}))[0].following).toBe(false);
    await expect(followLive(host,host.id,true)).rejects.toThrow();
  });
  it('fits screen content without cropping text',()=>{
    expect(fitRect(1000,1000,0,0,1920,1080)).toEqual({x:420,y:0,width:1080,height:1080});
    expect(fitRect(0,0,10,20,100,50)).toEqual({x:10,y:20,width:100,height:50});
  });
});
