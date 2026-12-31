import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { CrowRoutes } from '../App';
import { createPreparationTask, loginAsDevSample, searchPhase1Catalog } from '../lib/dataAdapter';
import { studyDate } from '../lib/studyDate';

function renderAppAt(initialPath = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <CrowRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

describe('Navigation, Student Home & Phase 1 Scope Boundaries', () => {
  it('renders persistent sidebar with all 12 destinations and implemented learning links', async () => {
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/');

    await screen.findByRole('heading', { level: 1, name: 'Discover on CROW' });

    const sidebar = within(screen.getByRole('complementary', { name: /Primary sidebar navigation/i }));

    expect(sidebar.getAllByRole('link')).toHaveLength(12);
    expect(sidebar.getByRole('link', { name: /^Home$/i })).toBeInTheDocument();
    expect(sidebar.getByRole('link', { name: /^My Preparation$/i })).toBeInTheDocument();
    expect(sidebar.getByRole('link', { name: /^Creator Space$/i })).toBeInTheDocument();
    expect(sidebar.getByRole('link', { name: /^CROW Academies$/i })).toBeInTheDocument();

    // Implemented discovery destinations are navigable.
    expect(sidebar.getByRole('link', { name: /Daily Briefings/i })).toHaveAttribute('href','/briefings');
    expect(sidebar.getByRole('link', { name: /Live Study Rooms/i })).toHaveAttribute('href','/study-rooms');
    expect(sidebar.getByRole('link', { name: /Live Study Rooms/i })).not.toHaveTextContent(/Ph 4/i);
    expect(sidebar.getByRole('link', { name: /Hourly Learning/i })).toHaveAttribute('href','/hourly-learning');
    expect(sidebar.getByRole('link', { name: /Hourly Learning/i })).not.toHaveTextContent(/Ph 5/i);
  });

  it('allows briefing discovery to explore examinations outside selected target categories', async () => {
    const user = userEvent.setup();
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/briefings');

    await user.click(await screen.findByRole('button', { name: 'My exams' }));
    const feed = () => screen.getAllByRole('article').map(a => a.textContent).join(' ');
    await waitFor(()=>expect(feed()).toContain('RRB JE'));
    expect(feed()).not.toContain('UPSC CSE');
    await user.click(screen.getByRole('button', { name: /Explore outside my exams/i }));
    await waitFor(()=>expect(feed()).toContain('UPSC CSE'));
    expect(screen.getByRole('option', { name: 'Banking (IBPS / SBI)' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Examination'), 'banking');
    expect(await screen.findByText(/No briefings match/)).toBeInTheDocument();
    await user.click(screen.getByText('Clear filters'));
    await waitFor(()=>expect(feed()).toContain('RRB JE'));
  });

  it('leads with fictional teaching previews and excludes personal records', async () => {
    const user = userEvent.setup();
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/briefings');
    await screen.findByText('Fictional development previews');
    const main = within(screen.getByRole('main'));
    expect(main.getByRole('heading', { level: 1 })).toHaveTextContent('Daily Briefings');
    expect(main.queryByText(/Preparation Workspace|Today’s Preparation|Upcoming Targets|Manual log|Two-Port Networks — Z/)).toBeNull();
    await waitFor(()=>expect(main.getAllByRole('link', { name: 'Meera Nair' })[0]).toHaveAttribute('href', '/creators/meera-network-lab'));
    expect(main.getAllByRole('link', { name: 'Rohan Deshmukh' }).length).toBeGreaterThan(0);
    await user.selectOptions(main.getByLabelText('Language'), 'hi');
    await waitFor(()=>expect(main.getAllByRole('article')).toHaveLength(1));
    await user.selectOptions(main.getByLabelText('Subject'), 'network-theory');
    await waitFor(()=>expect(main.queryByRole('article')).toBeNull());
    await user.selectOptions(main.getByLabelText('Language'), 'en');
    await user.type(main.getByLabelText('Search topics'), 'parallel');
    await waitFor(()=>expect(main.getAllByRole('article')).toHaveLength(1));
    expect(main.getByRole('heading', { name: /Two paths/ })).toBeVisible();
    expect(within(main.getByRole('article')).getByRole('button',{name:'Save'})).toBeEnabled();
    expect(main.getByRole('link',{name:/Watch Two paths/})).toHaveAttribute('href','/briefings/fixture-circuit?language=en&subject=network-theory');
  });

  it('keeps future discovery destinations visible alongside portrait briefing previews', async () => {
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/briefings');
    await screen.findByRole('heading', { name: 'Daily Briefings' });
    const main = within(screen.getByRole('main'));
    expect(main.getByRole('heading', { name: 'Live Study Rooms' })).toBeVisible();
    expect(main.getByRole('link', { name: 'View rooms' })).toHaveAttribute('href','/study-rooms');
    for (const [name,path] of [['Hourly Learning','/hourly-learning'],['CROW Academies','/academies'],
      ['Study resources','/resources'],['Roadmaps','/roadmaps'],['Community discussions','/qa']]) {
      expect(within(main.getByRole('navigation',{name:'More discovery'})).getByRole('link',{name})).toHaveAttribute('href',path);
    }
    await waitFor(()=>expect(main.getAllByRole('article')).toHaveLength(6));
  });

  it('leads Home with live discovery and honest empty video states', async () => {
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/');
    const main=within(await screen.findByRole('main'));
    await main.findByRole('heading',{name:'Discover on CROW'});
    const live=main.getByRole('heading',{name:'Live Study Rooms'});
    const briefings=main.getByRole('heading',{name:'Daily Briefings'});
    expect(live.compareDocumentPosition(briefings)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await main.findByText('No published Daily Briefings yet.')).toBeVisible();
    expect(main.queryByRole('link',{name:/Watch Two paths/})).toBeNull();
    expect(main.queryByText(/Today.s Preparation|Manual log|Upcoming Targets/)).toBeNull();
    for(const [name,path] of [['Public Interaction Box','/qa'],['Assessments','/assessments'],
      ['Published roadmaps','/resources?category=roadmap'],['Job and recruitment hub','/jobs']]) {
      expect(main.getByRole('link',{name})).toHaveAttribute('href',path);
    }
  });

  it('returns completed onboarding to discovery Home', async () => {
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/onboarding');
    expect(await screen.findByRole('heading',{name:'Discover on CROW'})).toBeVisible();
    expect(screen.queryByRole('heading',{name:'Student Onboarding & Preparation Profile'})).toBeNull();
  });

  it('rolls the study date at Indian midnight independent of the system timezone', () => {
    expect(studyDate(new Date('2026-12-31T18:29:59.999Z'))).toBe('2026-12-31');
    expect(studyDate(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01');
    expect(studyDate(new Date('2026-12-31T18:30:00Z'), 'UTC')).toBe('2026-12-31');
  });

  it('keeps prior records and manual logging accessible without inflating today', async () => {
    const user = userEvent.setup();
    const id = 'dev-user-student-1';
    await loginAsDevSample(id);
    await createPreparationTask(id, { title: 'Previous topic', taskDate: '2001-01-01', plannedMinutes: 999 });
    renderAppAt('/preparation');
    await screen.findByText(/Two-Port Networks — Z/);
    expect(screen.getByText('Preparation Targets')).toBeVisible();
    expect(screen.queryByText('Previous topic')).toBeNull();
    const before = screen.getByText(/Today recorded/).textContent;
    await user.click(screen.getByRole('button', { name: 'All dates' }));
    expect(screen.getByText('Previous topic')).toBeVisible();
    expect(screen.getByText(before)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Show today' }));
    await user.click(screen.getAllByRole('button', { name: '+15m' })[0]);
    await waitFor(() => expect(screen.queryByText(before)).toBeNull());
    await user.type(screen.getByLabelText('Topic / Task Title'), 'Fresh topic');
    await user.click(screen.getByRole('button', { name: 'Add Task' }));
    expect(await screen.findByText('Fresh topic')).toBeVisible();
  });

  it('puts creator study before sharing and excludes prior activity', async () => {
    const id = 'dev-user-creator-1';
    await loginAsDevSample(id);
    await createPreparationTask(id, { title: 'Old topic', taskDate: '2001-01-01', plannedMinutes: 999 });
    renderAppAt('/creator');
    const first = await screen.findByRole('heading', { name: 'Today’s Preparation' });
    expect(screen.getAllByRole('heading', { level: 2 })[0]).toBe(first);
    expect(screen.queryByText('Old topic')).toBeNull();
    expect(screen.getByText('180 min planned')).toBeVisible();
    expect(screen.getByText('150 min recorded')).toBeVisible();
    expect(screen.getByText('Create & Share')).toBeVisible();
    expect(screen.getByText('Group discussion')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Analytics' })).toHaveAttribute('href', '/creator/analytics');
  });

  it.each(['/creator', '/creator/analytics'])('sends students at %s to activation', async path => {
    await loginAsDevSample('dev-user-student-1');
    renderAppAt(path);
    await screen.findByRole('heading', { name: 'Become an Individual Creator on CROW' });
    expect(screen.queryByText('Create & Share')).toBeNull();
    expect(screen.queryByText(/Creator Analytics/)).toBeNull();
  });

  it('does not present a private creator’s records as shared, even to the owner', async () => {
    await loginAsDevSample('dev-user-creator-2');
    renderAppAt('/creators/rohan-polity-desk');
    await screen.findByText('Private Preparation Mode');
    expect(screen.queryByText(/Private Prelims revision/)).toBeNull();
  });

  it('preserves academy discovery navigation', async () => {
    const user = userEvent.setup();
    await loginAsDevSample('dev-user-student-1');
    renderAppAt();
    const sidebar = await screen.findByRole('complementary');
    await user.click(within(sidebar).getByRole('link', { name: 'CROW Academies' }));
    expect(await screen.findByRole('heading', { name: 'CROW Academies' })).toBeVisible();
  });

  it('opens briefing discovery alongside live room discovery', async () => {
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/briefings');

    expect(await screen.findByRole('link',{name:/Watch Two paths/})).toBeVisible();
    expect(screen.getByRole('link',{name:'View rooms'})).toHaveAttribute('href','/study-rooms');
  });

  it('searches across Phase 1 exams, subjects, creators, and academies', async () => {
    const results = await searchPhase1Catalog('Network');
    expect(results.subjects.some((s) => s.slug === 'network-theory')).toBe(true);
    expect(results.creators.some((c) => c.displayHandle === 'meera-network-lab')).toBe(true);
  });
});
