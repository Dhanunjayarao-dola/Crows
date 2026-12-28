import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bookmark, Play, Radio, Search, Share2, UserPlus } from 'lucide-react';
import { EXAMS, SUBJECTS, LANGUAGES, getExamBySlug, getSubjectBySlug, getLanguageByCode } from '../../config/taxonomy';
import { useAuth } from '../../context/AuthContext';
import { listBriefingPreviews } from '../../lib/dataAdapter';
import { BriefingArt } from './BriefingArt';
import './briefings.css';

function Briefing({ item }) {
  const name = item.creator.fullName.split(' (')[0];
  return (
    <article className="briefing">
      <BriefingArt item={item} />
      <div className="flex items-center gap-2 mt-3 text-xs text-[var(--crow-text-secondary)]">
        <strong className="text-[var(--crow-accent-lavender)]">{getExamBySlug(item.exam).name}</strong>
        · {getSubjectBySlug(item.subject).name}
      </div>
      <h2 className="font-bold text-[17px] leading-snug mt-1.5">{item.title}</h2>
      <div className="flex items-center gap-2 mt-3 text-xs">
        <Link to={'/creators/' + item.handle} className="inline-flex items-center gap-2 font-semibold hover:underline">
          <span className="briefing-avatar" aria-hidden="true">{name.split(' ').map(s => s[0])}</span>
          {name}
        </Link>
        <time className="ml-auto text-[var(--crow-text-secondary)]" dateTime={item.date}>
          {new Date(item.date).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })}
        </time>
      </div>
      <details className="text-xs my-3">
        <summary className="cursor-pointer text-[var(--crow-accent-lavender)] font-medium">
          {item.topic} · {getLanguageByCode(item.language).name}
        </summary>
        <p className="mt-2 text-sm leading-relaxed">{item.note}</p>
      </details>
      <div className="briefing-actions" aria-label="Unavailable until Phase 3" role="group">
        <button disabled><Play />Watch {item.duration}</button>
        <button disabled><UserPlus />Follow</button>
        <button disabled><Bookmark />Save</button>
        <button disabled><Share2 />Share</button>
      </div>
    </article>
  );
}

export function StudentHomePage() {
  const { user, backendStatus } = useAuth();
  const [params, setParams] = useSearchParams();
  const [topic, setTopic] = useState('');
  const exam = params.get('exam') || '';
  const subject = params.get('subject') || '';
  const language = params.get('language') || '';
  const mine = params.has('mine');
  const targets = user.targetExamSlugs || [];
  const previews = listBriefingPreviews();

  function change(key, value) {
    const next = new URLSearchParams(params);
    if (key === 'mine') next.delete('exam');
    if (key === 'exam') next.delete('mine');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  const matches = previews.filter(item =>
    (!mine || targets.includes(item.exam)) &&
    (!exam || item.exam === exam) &&
    (!subject || item.subject === subject) &&
    (!language || item.language === language) &&
    [item.topic, item.title, item.note].some(s => s.toLowerCase().includes(topic.trim().toLowerCase()))
  );

  return (
    <div className="briefings">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Daily Briefings</h1>
        {!backendStatus.isLiveBackend && <span className="text-xs text-[var(--crow-accent-lavender)]">Fictional development previews</span>}
      </div>
      <p className="text-sm text-[var(--crow-text-secondary)] mt-1">
        Explore two-minute lessons. Expand a topic for notes. Watch, follow, save and share arrive in Phase 3.
      </p>
      {!backendStatus.isLiveBackend && <>
        <div className="briefing-filters">
          <label className="flex items-center gap-2"><Search size={16} />
            <input type="search" placeholder="Search topics" aria-label="Search topics" value={topic}
              onChange={e => setTopic(e.target.value)} className="min-w-0 flex-1" />
          </label>
          <select aria-label="Examination" value={exam} onChange={e => change('exam', e.target.value)}>
            <option value="">All exams</option>
            {EXAMS.map(e => <option key={e.slug} value={e.slug}>{e.name}</option>)}
          </select>
          <select aria-label="Subject" value={subject} onChange={e => change('subject', e.target.value)}>
            <option value="">All subjects</option>
            {SUBJECTS.filter(s => previews.some(b => b.subject === s.slug)).map(s =>
              <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </select>
          <select aria-label="Language" value={language} onChange={e => change('language', e.target.value)}>
            <option value="">All languages</option>
            {LANGUAGES.filter(l => previews.some(b => b.language === l.code)).map(l =>
              <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
          {targets.length > 0 && <button aria-pressed={mine} onClick={() => change('mine', mine ? '' : '1')}>
            {mine ? 'Explore outside my exams' : 'My exams'}
          </button>}
        </div>
        <div className="briefing-grid">
          {matches.map(item => <Briefing item={item} key={item.art} />)}
        </div>
      </>}
      {!matches.length && <div className="py-12 text-center text-sm" role="status">
        {backendStatus.isLiveBackend ? 'Daily Briefings will open in Phase 3.' : <>
          No previews match these filters. <button className="underline cursor-pointer" onClick={() => {
            setParams({}); setTopic('');
          }}>Clear filters</button>
        </>}
      </div>}
      <section aria-labelledby="live-discovery" className="mt-8 border-t border-[var(--crow-border)] pt-5">
        <h2 id="live-discovery" className="text-lg font-bold">Live Study Rooms</h2>
        <Link to="/study-rooms" className="live-preview mt-3" aria-label="Live Study Rooms, Phase 4 preview">
          <span className="live-preview-art" aria-hidden="true"><Radio size={24}/><span>16:9 · Phase 4</span></span>
          <span>Explore the Study Rooms preview</span>
        </Link>
      </section>
      <nav aria-label="More discovery" className="flex flex-wrap gap-5 mt-6 border-t border-[var(--crow-border)] py-5 text-sm">
        <Link to="/hourly-learning">Hourly Learning</Link>
        <Link to="/academies">CROW Academies</Link>
        <Link to="/resources">Study resources</Link>
        <Link to="/roadmaps">Roadmaps</Link>
        <Link to="/qa">Community discussions</Link>
      </nav>
    </div>
  );
}
