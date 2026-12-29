import { useState } from 'react';
import { Bookmark, Share2, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { briefingAction } from '../../lib/briefings/service';
export async function shareBriefing(id) {
  const url=window.location.origin+'/briefings/'+encodeURIComponent(id);
  if(navigator.share) { await navigator.share({url}); return 'Shared.'; }
  if(navigator.clipboard) { await navigator.clipboard.writeText(url); return 'Link copied.'; }
  throw new Error('Sharing is unavailable in this browser.');
}
export function BriefingActions({item,onChange}) {
  const {user}=useAuth();
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function toggle(action,key){
    setBusy(true);setMessage('');
    try{await briefingAction(user,item.id,action,!item[key]);onChange(item.id,{[key]:!item[key]});}
    catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  return <div className="briefing-actions" role="group" aria-label="Briefing actions">
    <button disabled={busy||item.creatorId===user.id} aria-pressed={!!item.following} onClick={()=>toggle('follow','following')}><UserPlus/>{item.following?'Following':'Follow'}</button>
    <button disabled={busy} aria-pressed={!!item.saved} onClick={()=>toggle('save','saved')}><Bookmark/>{item.saved?'Saved':'Save'}</button>
    <button onClick={async()=>{try{setMessage(await shareBriefing(item.id));}catch(e){if(e.name!=='AbortError')setMessage(e.message);}}}><Share2/>Share</button>
    {message&&<span role="status">{message}</span>}
  </div>;
}
