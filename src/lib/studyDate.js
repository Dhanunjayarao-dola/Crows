import { useEffect, useState } from 'react';

export const STUDY_ZONE = 'Asia/Kolkata';

export function studyDate(instant = new Date(), timeZone = STUDY_ZONE) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant);
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return [fields.year, fields.month, fields.day].join('-');
}

export function useStudyDate() {
  const [today, setToday] = useState(() => studyDate());
  useEffect(() => {
    const refresh = () => setToday(studyDate());
    const timer = setInterval(refresh, 10000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return today;
}
