import { describe, it, expect, vi } from 'vitest';
import { prepareHostOperation } from '../../supabase/functions/_shared/live-room-access';

describe('live host preflight', () => {
  it('checks ownership before contacting LiveKit', async () => {
    const probe=vi.fn();
    await expect(prepareHostOperation({uid:'other',id:'room',listOwnRoom:async()=>({creator_id:'host'}),probe}))
      .rejects.toThrow('Host access required');
    expect(probe).not.toHaveBeenCalled();
  });
  it('fails before a room transition when LiveKit rejects the request', async () => {
    const probe=vi.fn().mockRejectedValue(Error('upstream 401'));
    await expect(prepareHostOperation({uid:'host',id:'room',listOwnRoom:async()=>({creator_id:'host'}),probe}))
      .rejects.toThrow('upstream 401');
    expect(probe).toHaveBeenCalledWith('ListParticipants','crow-live-room');
  });
  it('allows an authorized operation after the scoped probe succeeds', async () => {
    const room={creator_id:'host'},probe=vi.fn().mockResolvedValue(undefined);
    await expect(prepareHostOperation({uid:'host',id:'room',listOwnRoom:async()=>room,probe})).resolves.toBe(room);
    expect(probe).toHaveBeenCalledOnce();
  });
});
