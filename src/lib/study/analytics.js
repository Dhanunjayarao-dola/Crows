import { studyDate, STUDY_ZONE } from '../studyDate';
import { addDays } from '../preparation/calendar';

export const MAX_INTERVAL_MS = 4 * 60 * 60 * 1000;
export function intervalMs(interval, now = Date.now()) {
  const start = Date.parse(interval.startedAt);
  const end = interval.endedAt ? Date.parse(interval.endedAt) : now;
  return Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, Math.min(MAX_INTERVAL_MS, end - start)) : 0;
}

// India has a fixed UTC offset. Keep the zone explicit when introducing other zones.
export function daySlices(interval, now = Date.now()) {
  let start = Date.parse(interval.startedAt);
  const end = start + intervalMs(interval, now);
  const slices = [];
  while (start < end) {
    const day = studyDate(new Date(start), STUDY_ZONE);
    const next = Date.parse(addDays(day, 1) + 'T00:00:00+05:30');
    const stop = Math.min(end, next);
    if (stop <= start) break;
    slices.push({ day, ms: stop - start });
    start = stop;
  }
  return slices;
}

export function studyAnalytics(snapshot, tasks = [], today = studyDate()) {
  const byDay = new Map(), bySubject = new Map();
  const add = (day, subject, ms) => {
    if (!day || ms <= 0) return;
    byDay.set(day, (byDay.get(day) || 0) + ms);
    if (subject) bySubject.set(subject, (bySubject.get(subject) || 0) + ms);
  };
  const saved = new Map((snapshot.sessions || []).filter(s => s.state === 'saved').map(s => [s.id, s]));
  for (const interval of snapshot.intervals || []) {
    const session = saved.get(interval.sessionId);
    if (session && interval.endedAt)
      for (const slice of daySlices(interval)) add(slice.day, session.subjectId, slice.ms);
  }
  // Existing manually recorded minutes remain attributed to the original task date.
  for (const task of tasks) add(task.taskDate, task.subjectId || task.subjectSlug, (Number(task.recordedMinutes) || 0) * 60000);
  for (const entry of snapshot.manual || []) add(entry.day, entry.subjectId, entry.minutes * 60000);
  const days = [...byDay.keys()].filter(day => day <= today).sort();
  let longest = 0, run = 0, previous = '';
  for (const day of days) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  const current = previous === today || previous === addDays(today, -1) ? run : 0;
  return { byDay, bySubject, days: days.length, longest, current,
    total: [...byDay.values()].reduce((a,b) => a+b, 0) };
}
export function formatDuration(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}
