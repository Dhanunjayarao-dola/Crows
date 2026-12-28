import { studyDate } from '../studyDate';

// Calendar arithmetic uses UTC only as a representation of a date, never to
// determine the user's current local date.
export function addDays(date, amount) {
  const [y, m, d] = date.split('-').map(Number);
  const value = new Date(Date.UTC(y, m - 1, d + amount));
  return [value.getUTCFullYear(), String(value.getUTCMonth() + 1).padStart(2, '0'),
    String(value.getUTCDate()).padStart(2, '0')].join('-');
}

export function monthRange(date) {
  const first = date.slice(0, 7) + '-01';
  const [y, m] = first.split('-').map(Number);
  const next = new Date(Date.UTC(y, m, 1));
  const nextDate = [next.getUTCFullYear(), String(next.getUTCMonth() + 1).padStart(2, '0'), '01'].join('-');
  return { first, last: addDays(nextDate, -1), next: nextDate, previous: addDays(first, -1).slice(0, 7) + '-01' };
}

export function weekday(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
}

export function validDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date || '') && addDays(date, 0) === date;
}

export function validateRecurrence(rule) {
  if (!rule || !['once', 'daily', 'weekly', 'custom'].includes(rule.kind)
    || !validDate(rule.startDate) || (rule.endDate && (!validDate(rule.endDate) || rule.endDate < rule.startDate))
    || !Number.isInteger(Number(rule.interval ?? 1)) || Number(rule.interval ?? 1) < 1 || Number(rule.interval ?? 1) > 365) {
    throw new Error('Check the recurrence dates and interval.');
  }
  if (rule.kind === 'custom' && rule.dates) {
    if (!rule.dates.length || rule.dates.length > 366 || rule.dates.some(d =>
      !validDate(d) || d < rule.startDate || (rule.endDate && d > rule.endDate))) throw new Error('Check the custom dates.');
  } else if (['weekly', 'custom'].includes(rule.kind)
    && (!rule.weekdays?.length || rule.weekdays.some(d => !/^[1-7]$/.test(String(d))))) {
    throw new Error('Select at least one valid weekday.');
  }
  return rule;
}

export function recurrenceMatches(rule, date) {
  validateRecurrence(rule);
  if (!validDate(date) || date < rule.startDate || (rule.endDate && date > rule.endDate)) return false;
  if (rule.kind === 'once') return date === rule.startDate;
  const daysBetween = (a, b) => (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000;
  const interval = Number(rule.interval || 1);
  if (rule.kind === 'daily') return daysBetween(rule.startDate, date) % interval === 0;
  if (rule.kind === 'custom' && rule.dates) return rule.dates.includes(date);
  const monday = addDays(rule.startDate, 1 - weekday(rule.startDate));
  return Math.floor(daysBetween(monday, date) / 7) % interval === 0
    && rule.weekdays.map(Number).includes(weekday(date));
}

export function dateRange(first, last) {
  if (!validDate(first) || !validDate(last) || last < first
    || (Date.parse(last) - Date.parse(first)) / 86400000 > 92) throw new Error('Choose a range of at most 93 days.');
  const dates = [];
  for (let day = first; day <= last; day = addDays(day, 1)) dates.push(day);
  return dates;
}

export const todayInStudyZone = () => studyDate();
export const PROGRESS_STATES = ['not_started', 'in_progress', 'studied', 'practiced', 'revised'];

export function coverage(items, progress) {
  const leaves = items.filter(i => !items.some(child => child.parentId === i.id));
  const states = new Map(progress.map(p => [p.syllabusItemId, p.state]));
  const counts = { studied: 0, practiced: 0, revised: 0, total: leaves.length };
  for (const item of leaves) {
    const state = states.get(item.id);
    if (['studied', 'practiced', 'revised'].includes(state)) counts.studied++;
    if (['practiced', 'revised'].includes(state)) counts.practiced++;
    if (state === 'revised') counts.revised++;
  }
  return counts;
}
