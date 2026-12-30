// Authorize against the caller's RLS-aware RPC before contacting LiveKit.
export async function prepareHostOperation({ listOwnRoom, probe, uid, id }) {
  const room = await listOwnRoom(id);
  if (!room || room.creator_id !== uid) throw Error('Host access required');
  await probe('ListParticipants', 'crow-live-' + id);
  return room;
}
