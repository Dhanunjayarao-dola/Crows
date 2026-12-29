import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { listBriefings } from '../../lib/briefings/service';
import { getSubjectBySlug } from '../../config/taxonomy';
export function RevisionCollectionsPage(){
  const {user}=useAuth(),[items,setItems]=useState([]),[error,setError]=useState('');
  useEffect(()=>{let active=true;listBriefings(user,{saved:true}).then(x=>{if(active)setItems(x);}).catch(e=>{if(active)setError(e.message);});return ()=>{active=false;};},[user]);
  const subjects=[...new Set(items.map(b=>b.subject))].sort();
  return <section className="space-y-5"><Link to="/">← Home discovery</Link><h1 className="text-2xl font-bold">Revision collections</h1>
    <p>Saved briefings grouped by subject.</p>{error&&<p role="alert">{error}</p>}
    {!items.length&&!error&&<p>No saved briefings yet.</p>}
    {subjects.map(s=><section key={s}><h2 className="font-bold">{getSubjectBySlug(s)?.name||s}</h2>
      <ul>{items.filter(b=>b.subject===s).map(b=><li key={b.id}><Link className="underline" to={'/briefings/'+b.id}>{b.title}</Link></li>)}</ul>
    </section>)}
  </section>;
}
