import { expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { CrowRoutes } from '../App';
import { loginAsDevSample, listPreparationData } from '../lib/dataAdapter';

function renderCalendar() {
  return render(<QueryClientProvider client={new QueryClient()}>
    <ThemeProvider><AuthProvider><MemoryRouter initialEntries={['/preparation/calendar']}>
      <CrowRoutes />
    </MemoryRouter></AuthProvider></ThemeProvider>
  </QueryClientProvider>);
}

it('plans a date in the calendar using the same records as My Preparation', async () => {
  const user = userEvent.setup();
  await loginAsDevSample('dev-user-student-1');
  renderCalendar();
  await screen.findByRole('heading', { name: 'Preparation Calendar' });
  await screen.findByRole('heading', { name: /Daily preparation/ });
  const plan = within(screen.getByRole('heading', { name: 'Plan this date' }).parentElement);
  await user.type(plan.getByLabelText('Task title'), 'Calendar practice');
  await user.click(plan.getByRole('button', { name: 'Schedule task' }));
  await screen.findByText('Calendar practice');
  const records = await listPreparationData('dev-user-student-1');
  expect(records.tasks.some(t => t.title === 'Calendar practice' && !t.isPublic)).toBe(true);
  expect(within(screen.getByRole('main')).getByRole('link', { name: 'My Preparation' })).toBeVisible();
});

it('navigates calendar months without duplicating records', async () => {
  const user = userEvent.setup();
  await loginAsDevSample('dev-user-student-1');
  renderCalendar();
  await screen.findByRole('heading', { name: /Daily preparation/ });
  const before = (await listPreparationData('dev-user-student-1')).tasks.length;
  await user.click(screen.getByRole('button', { name: 'Next month' }));
  await waitFor(() => expect(screen.queryByText('Loading calendar…')).not.toBeInTheDocument());
  await user.click(screen.getByRole('button', { name: 'Previous month' }));
  expect((await listPreparationData('dev-user-student-1')).tasks).toHaveLength(before);
});
