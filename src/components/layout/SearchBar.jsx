import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { searchCommunity } from '../../lib/community/service';
import '../../pages/community/community.css';

export function SearchBar() {
  const navigate=useNavigate();
  const [q, setQ] = useState(''), [suggestions, setSuggestions] = useState([]), [focused, setFocused] = useState(false);
  useEffect(() => {
    let active = true;
    if (q.trim().length < 2 || !focused) { setSuggestions([]); return; }
    const timer = setTimeout(() => searchCommunity(q.trim()).then(r => { if (active) setSuggestions(r.slice(0, 5)); })
      .catch(() => { if (active) setSuggestions([]); }), 200);
    return () => { active = false; clearTimeout(timer); };
  }, [q, focused]);
  return <form className="community-searchbar" action="/search" onSubmit={e => {
    e.preventDefault(); const term = q.trim(); if (!term) return;
    setFocused(false); navigate('/search?q=' + encodeURIComponent(term));
  }}>
    <input type="search" aria-label="Global search" placeholder="Search CROW learning and community"
      value={q} onChange={e => setQ(e.target.value)} onFocus={() => setFocused(true)}
      onBlur={() => setTimeout(() => setFocused(false), 150)} />
    <button type="submit" aria-label="Search">Search</button>
    {focused && suggestions.length > 0 && <div className="community-suggestions">{suggestions.map(r =>
      <Link key={r.category + r.id} to={r.path} onClick={() => { setQ(''); setFocused(false); }}>{r.title} <small>{r.category}</small></Link>)}
    </div>}
  </form>;
}
