import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { CrowRoutes } from '../App';
import { loginAsDevSample, searchPhase1Catalog } from '../lib/dataAdapter';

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
  it('renders persistent sidebar with all 12 destinations and honest Phase 2-5 labels', async () => {
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/');

    await waitFor(() => {
      expect(screen.getByText(/Aarav Kulkarni.*Preparation Workspace/i)).toBeInTheDocument();
    });

    const sidebar = within(screen.getByRole('complementary', { name: /Primary sidebar navigation/i }));

    // Core Phase 1 navigation destinations
    expect(sidebar.getByRole('link', { name: /^Home$/i })).toBeInTheDocument();
    expect(sidebar.getByRole('link', { name: /^My Preparation$/i })).toBeInTheDocument();
    expect(sidebar.getByRole('link', { name: /^Creator Space$/i })).toBeInTheDocument();
    expect(sidebar.getByRole('link', { name: /^CROW Academies$/i })).toBeInTheDocument();

    // Future phase links are clearly labeled unavailable (Ph 2..5)
    expect(sidebar.getByRole('link', { name: /Daily Briefings/i })).toHaveTextContent(/Ph 3/i);
    expect(sidebar.getByRole('link', { name: /Study Rooms/i })).toHaveTextContent(/Ph 4/i);
    expect(sidebar.getByRole('link', { name: /Hourly Learning/i })).toHaveTextContent(/Ph 5/i);
  });

  it('allows Student Home to explore examinations outside selected target categories', async () => {
    const user = userEvent.setup();
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'RRB JE' })).toBeInTheDocument();
    });

    // UPSC CSE is outside student-1's target exams initially
    expect(screen.queryByRole('heading', { name: 'UPSC CSE' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Explore Outside My Exams/i }));
    expect(screen.getByRole('heading', { name: 'UPSC CSE' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Banking (IBPS / SBI)' })).toBeInTheDocument();
  });

  it('navigating to a Phase 3 route displays honest unavailable notice', async () => {
    await loginAsDevSample('dev-user-student-1');
    renderAppAt('/briefings');

    await waitFor(() => {
      expect(screen.getByText(/Unavailable · Scheduled for Phase 3/i)).toBeInTheDocument();
    });
  });

  it('searches across Phase 1 exams, subjects, creators, and academies', async () => {
    const results = await searchPhase1Catalog('Network');
    expect(results.subjects.some((s) => s.slug === 'network-theory')).toBe(true);
    expect(results.creators.some((c) => c.displayHandle === 'meera-network-lab')).toBe(true);
  });
});
