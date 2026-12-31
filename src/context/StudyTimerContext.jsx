import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { getStudySnapshot, transitionStudy } from '../lib/study/service';
import { intervalMs } from '../lib/study/analytics';

const TimerContext = createContext(null);
export function StudyTimerProvider({ children }) {
  const { user } = useAuth();
  const uid = user?.id;
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, updateMode] = useState('minimized');
  const [draft, setDraft] = useState({});
  const [tick, setTick] = useState(Date.now());
  const offset = useRef(0), generation = useRef(0);
  const setMode = useCallback(value => {
    updateMode(value);
    try { if (uid) localStorage.setItem('crow_timer_mode_' + uid,value); } catch { /* UI preference only */ }
  }, [uid]);
  const refresh = useCallback(async () => {
    if (!uid) return;
    const request = ++generation.current;
    try {
      const data = await getStudySnapshot(uid);
      if (request !== generation.current) return;
      offset.current = Date.parse(data.serverTime) - Date.now() || 0;
      setSnapshot(data); setError('');
    } catch (e) {
      if (request === generation.current) setError(e.message);
    }
  }, [uid]);
  useEffect(() => {
    setSnapshot(null); setDraft({}); setError('');
    let preference = 'minimized';
    try { preference = localStorage.getItem('crow_timer_mode_' + uid) || preference; } catch { /* optional */ }
    updateMode(['hidden','minimized','compact','expanded'].includes(preference) ? preference : 'minimized');
    refresh();
    const sync = () => refresh();
    window.addEventListener('crow-study-change', sync);
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => {
      generation.current++;
      window.removeEventListener('crow-study-change', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
    };
  }, [refresh, uid]);
  const session = snapshot?.sessions.find(s => s.state !== 'saved') || null;
  useEffect(() => {
    if (session?.state !== 'running') return undefined;
    setTick(Date.now());
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session?.id, session?.state]);
  const elapsed = useMemo(() => (snapshot?.intervals || [])
    .filter(i => i.sessionId === session?.id)
    .reduce((sum,i) => sum + intervalMs(i,tick + offset.current), 0), [snapshot, session?.id, tick]);
  async function transition(action, context = {}) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await transitionStudy(uid, action, action === 'start' ? context :
        { sessionId: session?.id, version: session?.version });
      await refresh();
      if (action === 'save') setMode('minimized');
      else if (action === 'start') setMode('compact');
    } catch (e) { await refresh(); setError(e.message); }
    finally { setBusy(false); }
  }
  function openTimer(context = {}) { setDraft(context); setMode('expanded'); }
  return <TimerContext.Provider value={{ snapshot, session, elapsed, error, busy, mode, setMode,
    draft, setDraft, openTimer, transition, refresh }}>
    {children}
  </TimerContext.Provider>;
}
export function useStudyTimer() { return useContext(TimerContext); }
