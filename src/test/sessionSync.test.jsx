import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../context/ThemeContext';
import { RegisterPage, LoginPage } from '../pages/auth/AuthPages';
import { beforeEach, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../context/AuthContext';
import {
  getCurrentSession, completePasswordReset, requestPasswordReset, updatePreparationTask, getCreatorPublicView,
  deleteOwnAccount, createInstituteOnboarding, getAcademyDashboardForUser,
} from '../lib/dataAdapter';

const backend = vi.hoisted(() => ({
  auth: {
    onAuthStateChange: vi.fn(), getSession: vi.fn(), getUser: vi.fn(),
    signOut: vi.fn(), updateUser: vi.fn(),
    signUp: vi.fn(), signInWithPassword: vi.fn(), resetPasswordForEmail: vi.fn(),
  },
  from: vi.fn(), rpc: vi.fn(),
}));
vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true, isDevelopment: false, isGoogleAuthConfigured: false, supabase: backend,
  takeInitialRecovery: () => null,
}));

let notify;
let profile;
const unsubscribe = vi.fn();
const session = { user: { id: 'owner', email: 'owner@example.invalid' }, expires_at: Math.floor(Date.now()/1000) + 600 };

function Probe() {
  const { user, recoveryUserId, isLoading, authError } = useAuth();
  return <p>{isLoading ? 'loading' : authError || recoveryUserId || user?.fullName || 'signed out'}</p>;
}

beforeEach(() => {
  vi.clearAllMocks();
  profile = { id: 'owner', full_name: 'Example', account_status: 'active' };
  backend.auth.onAuthStateChange.mockImplementation(callback => {
    notify = callback;
    return { data: { subscription: { unsubscribe } } };
  });
  backend.auth.getSession.mockResolvedValue({ data: { session } });
  backend.auth.getUser.mockResolvedValue({ data: { user: session.user } });
  backend.auth.signOut.mockResolvedValue({ error: null });
  backend.auth.updateUser.mockResolvedValue({ error: null });
  backend.from.mockImplementation(table => {
    const chain = { select: () => chain, update: () => chain,
      eq: () => table === 'user_roles' ? { data: [{ role_code: 'student' }] } : chain,
      single: () => table === 'profiles' ? { data: profile } : { error: { code: '42501' } } };
    return chain;
  });
  backend.rpc.mockResolvedValue({ data: [] });
});

function renderSignedOut(page) {
  backend.auth.getSession.mockResolvedValue({ data: { session: null } });
  render(<MemoryRouter><ThemeProvider><AuthProvider>{page}</AuthProvider></ThemeProvider></MemoryRouter>);
  fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: session.user.email } });
}

it('requests a root signup callback and offers link-only confirmation', async () => {
  backend.auth.signUp.mockResolvedValueOnce({ data: { user: session.user, session: null } });
  renderSignedOut(<RegisterPage />);
  fireEvent.change(screen.getByLabelText(/Full Name/), { target: { value: 'Example' } });
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'test-only' } });
  fireEvent.click(screen.getByRole('button', { name: /Register & Verify/ }));
  await screen.findByText(/open the confirmation link/i);
  expect(screen.queryByLabelText(/verification code/i)).toBeNull();
  expect(backend.auth.signUp).toHaveBeenCalledWith(expect.objectContaining({
    options: { emailRedirectTo: window.location.origin + '/', data: { full_name: 'Example' } },
  }));
});

it('directs unconfirmed hosted logins to their email link', async () => {
  backend.auth.signInWithPassword.mockResolvedValueOnce({ error: { code: 'email_not_confirmed' } });
  renderSignedOut(<LoginPage />);
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'test-only' } });
  fireEvent.click(screen.getByRole('button', { name: /^Sign in$/i }));
  await screen.findByText(/open the confirmation link/i);
  expect(screen.queryByLabelText(/verification code/i)).toBeNull();
});

it('requests the explicit recovery callback', async () => {
  backend.auth.resetPasswordForEmail.mockResolvedValueOnce({ error: null });
  await requestPasswordReset(session.user.email);
  expect(backend.auth.resetPasswordForEmail).toHaveBeenCalledWith(session.user.email,
    { redirectTo: window.location.origin + '/reset-password' });
});

it('restores active sessions, tracks sign-out, sign-in, recovery and unsubscribe', async () => {
  const view = render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText('Example');
  act(() => notify('SIGNED_OUT', null));
  await screen.findByText('signed out');
  act(() => notify('SIGNED_IN', session));
  await screen.findByText('Example');
  act(() => notify('PASSWORD_RECOVERY', session));
  await screen.findByText('owner');
  view.unmount();
  expect(unsubscribe).toHaveBeenCalledOnce();
});

it('does not resurrect a stale session after logout', async () => {
  let release;
  backend.auth.getSession.mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
  render(<AuthProvider><Probe /></AuthProvider>);
  act(() => notify('SIGNED_OUT', null));
  await act(async () => release({ data: { session } }));
  expect(screen.getByText('signed out')).toBeVisible();
});

it.each(['suspended','pending_deletion'])('fails closed on a refresh for %s', async status => {
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText('Example');
  profile.account_status = status;
  act(() => notify('TOKEN_REFRESHED', session));
  await waitFor(() => expect(screen.getByText(/Session unavailable/)).toBeVisible());
});

it('rejects expired sessions and failed updates', async () => {
  backend.auth.getSession.mockResolvedValueOnce({ data: { session: { ...session, expires_at: 1 } } });
  await expect(getCurrentSession()).rejects.toThrow(/expired/);
  await expect(updatePreparationTask('owner','task',{ status: 'completed' })).rejects.toThrow(/Access denied/);
});

it('requires matching recovery context and signs out after updating', async () => {
  const payload = { newPassword: 'example-only' };
  await expect(completePasswordReset(payload)).rejects.toThrow(/recovery/);
  await expect(completePasswordReset({ ...payload, recoveryUserId: 'other' })).rejects.toThrow(/recovery/);
  expect(backend.auth.updateUser).not.toHaveBeenCalled();
  await completePasswordReset({ ...payload, recoveryUserId: 'owner' });
  expect(backend.auth.signOut).toHaveBeenCalledOnce();
});

it('never reports a rejected academy bootstrap or missing membership as successful', async () => {
  backend.rpc.mockResolvedValueOnce({ error: { code: '42501' } });
  await expect(createInstituteOnboarding('owner', { name: 'Example', officialEmail: 'office@example.invalid' }))
    .rejects.toThrow(/Access denied/);
  expect(backend.rpc).toHaveBeenCalledTimes(1);
  expect(backend.rpc).toHaveBeenCalledWith('crow_create_institute', expect.any(Object));
  backend.rpc.mockResolvedValueOnce({ error: { code: '42501' } });
  await expect(getAcademyDashboardForUser('owner', 'other')).rejects.toThrow(/Access denied/);
});

it('matches the Auth email and reports a pending request without purging records', async () => {
  await expect(deleteOwnAccount('owner', 'wrong@example.invalid')).rejects.toThrow(/does not match/);
  expect(backend.auth.signOut).not.toHaveBeenCalled();
  expect(await deleteOwnAccount('owner', 'owner@example.invalid')).toEqual({ deleted: false, pending: true });
  expect(backend.rpc).toHaveBeenLastCalledWith('crow_request_deletion', { confirmation: 'owner@example.invalid' });
  expect(backend.auth.signOut).toHaveBeenCalledOnce();
});

it('uses only restricted RPCs for other creators and skips private task reads', async () => {
  backend.rpc.mockResolvedValueOnce({ data: [{ preparation_mode: 'private' }] });
  expect((await getCreatorPublicView('sample')).tasks).toEqual([]);
  expect(backend.rpc).toHaveBeenCalledTimes(1);
  backend.rpc.mockResolvedValueOnce({ data: [{ preparation_mode: 'public' }] })
    .mockResolvedValueOnce({ data: [{ title: 'Topic', task_date: '2026-12-10' }] });
  const view = await getCreatorPublicView('sample');
  expect(view.tasks[0].taskDate).toBe('2026-12-10');
  expect(backend.rpc).toHaveBeenLastCalledWith('crow_shared_tasks', { handle: 'sample' });
  expect(backend.from).not.toHaveBeenCalled();
});
