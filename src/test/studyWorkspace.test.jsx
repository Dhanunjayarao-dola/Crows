import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import { CrowRoutes } from '../App';
import { changePreparationWorkspace, loginAsDevSample, updateCreatorPreparationMode } from '../lib/dataAdapter';
import { changeStudy, getSharedStudy, getStudySnapshot, transitionStudy, uploadStudyDocument } from '../lib/study/service';
import { daySlices, formatDuration, studyAnalytics } from '../lib/study/analytics';

describe('study ledger', () => {
  it('rejects invalid and oversized PDFs before accessing storage', async () => {
    const invalid = { size: 5, slice: () => ({ arrayBuffer: async () => new TextEncoder().encode('hello').buffer }) };
    await expect(uploadStudyDocument('dev-user-student-1', invalid, 'Invalid')).rejects.toThrow(/not a PDF/);
    await expect(uploadStudyDocument('dev-user-student-1', { size: 20971521 }, 'Large')).rejects.toThrow(/20 MB/);
  });
  it('splits active intervals at Indian midnight and excludes pauses and excess time', () => {
    const a = { startedAt:'2026-12-28T18:29:30Z', endedAt:'2026-12-28T18:31:00Z' };
    expect(daySlices(a)).toEqual([{ day:'2026-12-28',ms:30000 },{ day:'2026-12-29',ms:60000 }]);
    const result = studyAnalytics({ sessions:[{ id:'s',state:'saved',subjectId:'math' }],
      intervals:[a,{ sessionId:'s',startedAt:'2026-12-29T00:00:00Z',endedAt:'2026-12-29T10:00:00Z' }],
      manual:[{ day:'2026-12-27',subjectId:'math',minutes:5 },{ day:'2026-12-28',subjectId:'math',minutes:1 }] }, [], '2026-12-29');
    // Only intervals attached to a saved session count.
    expect(result.total).toBe(4 * 3600000 + 360000);
    expect(result.current).toBe(3);
    expect(formatDuration(result.total)).toBe('04:06:00');
  });
  it('serializes transitions, preserves pauses and rejects stale versions', async () => {
    const uid = 'dev-user-student-1';
    await loginAsDevSample(uid);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-28T18:29:00Z'));
      await transitionStudy(uid,'start',{ subjectId:'network-theory' });
      let s = (await getStudySnapshot(uid)).sessions[0];
      vi.advanceTimersByTime(60000);
      await transitionStudy(uid,'pause',{ sessionId:s.id,version:1 });
      await expect(transitionStudy(uid,'resume',{ sessionId:s.id,version:1 })).rejects.toThrow(/changed/);
      vi.advanceTimersByTime(300000);
      await transitionStudy(uid,'resume',{ sessionId:s.id,version:2 });
      vi.advanceTimersByTime(120000);
      await transitionStudy(uid,'save',{ sessionId:s.id,version:3 });
      const snapshot = await getStudySnapshot(uid);
      expect(snapshot.intervals).toHaveLength(2);
      expect(studyAnalytics(snapshot,[],'2026-12-29').total).toBe(180000);
      expect(snapshot.sessions[0].state).toBe('saved');
    } finally { vi.useRealTimers(); }
  });
  it('shares only selected fields and immediately hides them in private mode', async () => {
    const owner = 'dev-user-creator-1', viewer = 'dev-user-student-1';
    await loginAsDevSample(owner);
    const topic = await changePreparationWorkspace(owner,'topic_create',{ subjectId:'network-theory',title:'Shared topic' });
    await changePreparationWorkspace(owner,'topic_progress',{ topicId:topic.id,state:'studied' });
    await changeStudy(owner,'diary',{ day:'2026-12-28',note:'Private diary' });
    await changeStudy(owner,'share',{ enabled:true,progress:true,topics:[topic.id],tasks:[],days:['2026-12-28'] });
    const shared = await getSharedStudy('meera-network-lab',viewer);
    expect(shared.topics[0].title).toBe('Shared topic');
    expect(JSON.stringify(shared)).not.toContain('Private diary');
    expect(shared).not.toHaveProperty('documents');
    await updateCreatorPreparationMode(owner,'private');
    expect(await getSharedStudy('meera-network-lab',viewer)).toBeNull();
    expect((await getStudySnapshot(viewer)).diary).toEqual([]);
  });
});

it('opens the circular timer, starts, pauses and saves from the workspace', async () => {
  const user = userEvent.setup();
  await loginAsDevSample('dev-user-student-1');
  render(<QueryClientProvider client={new QueryClient()}><ThemeProvider><AuthProvider>
    <MemoryRouter initialEntries={['/study']}><CrowRoutes/></MemoryRouter>
  </AuthProvider></ThemeProvider></QueryClientProvider>);
  await screen.findByRole('heading',{ name:'Study Workspace' });
  await user.click(screen.getByRole('button',{ name:'Open timer' }));
  const subject = await screen.findByLabelText('Subject',{ selector:'#timer-subject' });
  await user.selectOptions(subject,'network-theory');
  await waitFor(() => expect(screen.getByRole('button',{ name:'Start' })).toBeEnabled());
  await user.click(screen.getByRole('button',{ name:'Start' }));
  await user.click(await screen.findByRole('button',{ name:'Pause' }));
  await user.click(await screen.findByRole('button',{ name:'Resume' }));
  await user.click(await screen.findByRole('button',{ name:'Pause' }));
  await user.click(await screen.findByRole('button',{ name:'Save' }));
  await screen.findByRole('button',{ name:'Open study timer' });
  expect((await getStudySnapshot('dev-user-student-1')).sessions[0].state).toBe('saved');
});

it('keeps private diary notes and manual study on the selected calendar date', async () => {
  const user = userEvent.setup();
  await loginAsDevSample('dev-user-student-1');
  render(<QueryClientProvider client={new QueryClient()}><ThemeProvider><AuthProvider>
    <MemoryRouter initialEntries={['/preparation/calendar']}><CrowRoutes/></MemoryRouter>
  </AuthProvider></ThemeProvider></QueryClientProvider>);
  await screen.findByRole('heading',{ name:'Daily diary' });
  await user.type(screen.getByLabelText('Private daily notes'),'Private revision notes');
  await user.click(screen.getByRole('button',{ name:'Save private note' }));
  await waitFor(async () => expect((await getStudySnapshot('dev-user-student-1')).diary[0]?.note).toBe('Private revision notes'));
  await user.click(screen.getByText('Add past or additional study'));
  await user.selectOptions(screen.getByLabelText('Subject',{ selector:'#manual-subject' }),'network-theory');
  await user.click(screen.getByRole('button',{ name:'Add manual entry' }));
  await waitFor(async () => expect((await getStudySnapshot('dev-user-student-1')).manual[0]?.minutes).toBe(30));
});
