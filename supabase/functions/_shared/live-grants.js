// Grants are constructed only after the server has authorized the room and role.
export function liveGrants(roomName, host) {
  return {room:roomName,roomJoin:true,canSubscribe:true,canPublish:host===true,canPublishData:false,
    ...(host===true?{canPublishSources:['camera','microphone','screen_share','screen_share_audio']}:{})};
}
